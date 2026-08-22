import { ISTINAF_PROMPT, MEVZUAT_PROMPT, DILEKCE_PROMPT, KARAR_PROMPT } from "../prompts/tr-legal.js";

function agentPrompt(agent) {
  return agent === "istinaf"
    ? ISTINAF_PROMPT
    : agent === "dilekce"
      ? DILEKCE_PROMPT
      : agent === "mevzuat"
        ? MEVZUAT_PROMPT
        : agent === "karar"
          ? KARAR_PROMPT
          : "";
}

export async function runAgent(engine, agent, message, history, acl, caseInfo = null) {
  return engine.query(message, history, acl, agentPrompt(agent), { agent, caseInfo });
}

export async function *runAgentStream(engine, agent, message, history, acl, caseInfo = null) {
  yield* engine.queryStream(message, history, acl, agentPrompt(agent), { agent, caseInfo });
}
