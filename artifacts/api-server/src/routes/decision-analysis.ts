import { Router, type IRouter } from "express";
import {
  AnalyzeDecisionBody,
  AnalyzeDecisionResponse,
  type DecisionAnalysisResponse,
  type DecisionInput,
  type OptionAssessment,
} from "@workspace/api-zod";

const router: IRouter = Router();
const model = process.env.OPENAI_MODEL?.trim() || "gpt-6.1-sol";

const stringList = {
  type: "array",
  items: { type: "string" },
};

const assessmentSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "optionName",
    "pros",
    "cons",
    "risks",
    "opportunities",
    "threats",
    "tradeoffSummary",
    "conditionalFit",
    "knownFacts",
    "assumptions",
  ],
  properties: {
    optionName: { type: "string" },
    pros: stringList,
    cons: stringList,
    risks: stringList,
    opportunities: stringList,
    threats: stringList,
    tradeoffSummary: { type: "string" },
    conditionalFit: { type: "string" },
    knownFacts: stringList,
    assumptions: stringList,
  },
};

const modelOutputSchema = {
  type: "object",
  additionalProperties: false,
  required: ["assessments", "recommendation", "followUpQuestions"],
  properties: {
    assessments: {
      type: "array",
      items: assessmentSchema,
    },
    recommendation: {
      type: "object",
      additionalProperties: false,
      required: ["optionName", "rationale", "caveats", "conditions"],
      properties: {
        optionName: { type: "string" },
        rationale: { type: "string" },
        caveats: stringList,
        conditions: stringList,
      },
    },
    followUpQuestions: stringList,
  },
} as const;

function splitFacts(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function buildDemoAnalysis(input: DecisionInput): DecisionAnalysisResponse {
  const priorityList = input.priorities;
  const focus = priorityList.length
    ? `your priorities (${priorityList.join(", ")})`
    : "the priorities you decide matter most";
  const facts = splitFacts(input.context.knownFacts);
  const constraints = input.context.constraints.trim();
  const budget = input.context.budget.trim();

  const assessments: OptionAssessment[] = input.options.map((optionName) => ({
    optionName,
    pros: [
      `Could be a fit for ${focus} if its actual terms support those needs.`,
      "Keeps this path available while you gather comparable details.",
    ],
    cons: [
      "The option label alone does not confirm its benefits, requirements, or day-to-day experience.",
      "Choosing it may mean giving up advantages available through the other options.",
    ],
    risks: [
      "A key assumption about the option may be wrong; verify important details with a reliable source.",
      "A constraint or cost not listed in the draft could change how workable it is.",
    ],
    opportunities: [
      "Ask whether the terms or timing can be adjusted to better match your priorities.",
      "Request a concrete example of what success would look like before committing.",
    ],
    threats: [
      "Changes outside your control could affect the option after you decide.",
      "Unverified requirements could create pressure or expense later.",
    ],
    tradeoffSummary:
      "Illustrative demo only: the option has not been researched, so its strongest tradeoff is still an open question.",
    conditionalFit:
      `Explore this option further if it can meet your stated constraints and provide evidence for the outcomes you value: ${focus}.`,
    knownFacts: facts,
    assumptions: [
      `Assumes “${optionName}” is available on terms you can confirm; no external facts were checked.`,
      ...(budget ? [`The budget note (“${budget}”) is user-provided context, not a verified quote or total cost.`] : []),
      ...(constraints ? ["The listed constraints are treated as requirements to check, not as facts about the option."] : []),
    ],
  }));

  return {
    source: "demo",
    assessments,
    recommendation: {
      optionName: input.options[0],
      rationale:
        "The local illustrative demo cannot establish that one option is better from the information provided. Treat this option only as a starting point to pressure-test, not a choice or ranking.",
      caveats: [
        "This is a rule-based example, not an AI analysis or independent research.",
        "The first option is shown only as a neutral starting point; no comparative evidence was used to select it.",
      ],
      conditions: [
        "Compare the same decision-critical facts for every option.",
        "Replace assumptions with confirmed details before making a commitment.",
      ],
    },
    followUpQuestions: [
      "Which missing fact would most change how you view each option?",
      "What would make an option unacceptable, even if it looks attractive in other ways?",
      "Can you test or learn more about one option before committing?",
    ],
  };
}

async function requestModelAnalysis(input: DecisionInput): Promise<DecisionAnalysisResponse> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return buildDemoAnalysis(input);
  }

  const providerResponse = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(45_000),
    body: JSON.stringify({
      model,
      max_completion_tokens: 8192,
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "decision_analysis",
          strict: true,
          schema: modelOutputSchema,
        },
      },
      messages: [
        {
          role: "system",
          content:
            "You help people examine decisions without choosing on their behalf. Analyze every option fairly and with comparable depth. Do not create numerical scores, rankings, or unsupported facts. Use only the user's knownFacts as facts; mark anything inferred or not verified as an assumption. Separate benefits, drawbacks, risks, opportunities, and threats. Make the recommendation explicitly tentative: name one option worth exploring only if the supplied evidence or priorities support it; otherwise name a neutral starting point and clearly say there is not enough evidence to prefer it. State caveats and conditions. Never imply that you researched options externally. Include concise, useful follow-up questions.",
        },
        {
          role: "user",
          content: JSON.stringify(input),
        },
      ],
    }),
  });

  if (!providerResponse.ok) {
    const error = new Error("OpenAI returned an unsuccessful response.");
    Object.assign(error, { status: providerResponse.status });
    throw error;
  }

  const providerPayload: unknown = await providerResponse.json();
  if (!providerPayload || typeof providerPayload !== "object") {
    throw new Error("OpenAI returned an invalid response.");
  }
  const choices = (providerPayload as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || !choices[0] || typeof choices[0] !== "object") {
    throw new Error("OpenAI returned no analysis.");
  }
  const message = (choices[0] as { message?: unknown }).message;
  if (!message || typeof message !== "object") {
    throw new Error("OpenAI returned no analysis.");
  }
  const content = (message as { content?: unknown }).content;
  if (typeof content !== "string" || !content.trim()) {
    throw new Error("OpenAI returned empty analysis.");
  }

  const decoded: unknown = JSON.parse(content);
  if (!decoded || typeof decoded !== "object" || Array.isArray(decoded)) {
    throw new Error("OpenAI returned malformed analysis.");
  }
  const validated = AnalyzeDecisionResponse.safeParse({
    ...(decoded as Record<string, unknown>),
    source: "ai",
  });
  if (!validated.success) {
    throw new Error("OpenAI analysis did not match the required structure.");
  }

  const response = validated.data;
  const assessmentNames = response.assessments.map((assessment) => assessment.optionName.trim());
  const optionsMatch =
    response.assessments.length === input.options.length &&
    input.options.every((option) => assessmentNames.includes(option)) &&
    assessmentNames.every((name) => input.options.includes(name));
  if (!optionsMatch || !input.options.includes(response.recommendation.optionName)) {
    throw new Error("OpenAI analysis did not preserve the supplied options.");
  }

  return response;
}

router.post("/decisions/analyze", async (req, res): Promise<void> => {
  const parsed = AnalyzeDecisionBody.safeParse(req.body);
  if (!parsed.success) {
    req.log.warn({ issues: parsed.error.issues.map(({ path, code }) => ({ path, code })) }, "Invalid decision analysis request");
    res.status(400).json({ error: "Enter a decision and 2–6 valid options." });
    return;
  }

  const input: DecisionInput = {
    ...parsed.data,
    decision: parsed.data.decision.trim(),
    options: parsed.data.options.map((option) => option.trim()),
    context: {
      constraints: parsed.data.context.constraints.trim(),
      knownFacts: parsed.data.context.knownFacts.trim(),
      budget: parsed.data.context.budget.trim(),
    },
  };
  const normalizedOptions = input.options.map((option) => option.toLocaleLowerCase());
  if (
    !input.decision ||
    input.options.some((option) => !option) ||
    new Set(normalizedOptions).size !== input.options.length ||
    new Set(input.priorities).size !== input.priorities.length
  ) {
    res.status(400).json({ error: "The decision and option names must be distinct and non-empty." });
    return;
  }

  try {
    const analysis = await requestModelAnalysis(input);
    res.json(AnalyzeDecisionResponse.parse(analysis));
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? error.status : undefined;
    req.log.error({ providerStatus: status }, "Decision analysis provider failed");
    res.status(502).json({
      error: "The AI analysis could not be completed. Your draft is still saved in this browser; try again.",
    });
  }
});

export default router;
