import type { AgentConfig, AgentIntelItem } from "./types";

/**
 * Parse the LLM response into structured AgentIntelItems.
 * Handles both clean JSON and JSON embedded in markdown code blocks.
 *
 * Shared between swarm.ts (global execution) and mission.ts (targeted missions).
 */
export function parseAgentResponse(
  content: string,
  agent: AgentConfig
): AgentIntelItem[] {
  try {
    // Extract JSON from potential markdown code blocks
    const jsonMatch = content.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/);
    const jsonStr = jsonMatch ? jsonMatch[1] : content;

    // Try to find a JSON object in the content
    const objectMatch = jsonStr.match(/\{[\s\S]*\}/);
    if (!objectMatch) return [];

    const parsed = JSON.parse(objectMatch[0]);
    const items = parsed.items || parsed.data || [];

    return items
      .filter(
        (item: Record<string, unknown>) => item && typeof item.title === "string" && item.title.trim()
      )
      .map(
        (item: Record<string, unknown>, i: number): AgentIntelItem => ({
          id: `${agent.id}-${Date.now()}-${i}`,
          title: String(item.title || ""),
          summary: String(item.summary || ""),
          category: agent.category,
          subcategory: String(item.subcategory || item.classification || item.type || ""),
          // Model-supplied links and locations have no independent evidence.
          timestamp: new Date().toISOString(),
        })
      );
  } catch {
    console.warn(`[Agent:${agent.id}] Failed to parse response`);
    return [];
  }
}
