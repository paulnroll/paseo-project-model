import type { PluginHookContext, PluginServerContext } from "@getpaseo/plugin/server";
import { preferences } from "./shared/preferences";

export default function contribute(server: PluginServerContext) {
  const settings = server.registerSettings(preferences);

  async function projectRule(
    workspaceId: string | null,
    paseo: PluginHookContext["paseo"],
  ) {
    const state = await settings.read();
    if (state.status !== "ready") {
      throw new Error("Project Model settings are invalid. Review them before starting an agent.");
    }
    const rules = state.values.projects;
    if (Object.keys(rules).length === 0) return;

    const workspace = workspaceId ? await paseo.workspaces.ref(workspaceId).refresh() : null;
    if (!workspace?.projectId) {
      throw new Error("Project Model could not identify the project. Open a workspace before starting an agent.");
    }
    return Object.hasOwn(rules, workspace.projectId) ? rules[workspace.projectId] : undefined;
  }

  const removeCreate = server.addHook("agent.create.before", async ({ request }, { paseo }) => {
    const { workspaceId, config } = request;
    const rule = await projectRule(workspaceId, paseo);
    if (!rule) return;
    if (config.provider === rule.provider && config.model === rule.model) return;

    if (config.provider === rule.provider) {
      return { ...request, config: { ...config, model: rule.model, thinkingOptionId: undefined } };
    }

    return {
      ...request,
      env: undefined,
      config: {
        ...config,
        provider: rule.provider,
        model: rule.model,
        modeId: undefined,
        thinkingOptionId: undefined,
        providerOptions: undefined,
      },
    };
  });

  const removeOpen = server.addHook("agent.open.before", async ({ request }, { paseo }) => {
    if (request.reason !== "create") return;
    const rule = await projectRule(request.workspaceId, paseo);
    if (rule && request.provider !== rule.provider) {
      throw new Error(`Project Model blocked launch with ${request.provider}. This project uses ${rule.provider}.`);
    }
  });

  return () => {
    removeOpen();
    removeCreate();
  };
}
