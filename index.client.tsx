import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  useComposer, useNewWorkspace, usePaseo, useSettings, type PluginClientContext, type PluginSurfaceProps,
} from "@getpaseo/plugin/client";
import { Action, SettingsAction, SettingsCard, SettingsRow, SettingsSection, SettingsSelect } from "@getpaseo/plugin/client/ui";
import { preferences } from "./shared/preferences";

function Settings({ host }: PluginSurfaceProps) {
  const paseo = usePaseo();
  const settings = useSettings(preferences);
  const [projectId, setProjectId] = useState("");
  const [selection, setSelection] = useState<{ provider: string; model: string }>();
  const saved = settings.status === "ready" ? settings.values.projects[projectId] : undefined;
  const provider = selection?.provider ?? saved?.provider ?? "";
  const model = selection?.model ?? saved?.model ?? "";

  const catalog = useQuery({
    queryKey: ["project-model", host.id, "catalog"],
    queryFn: async () => {
      const [projects, providers] = await Promise.all([
        paseo.projects.list(), paseo.providers.listAvailable(),
      ]);
      if (providers.error) throw new Error(providers.error);
      return {
        projects: projects.projects.map((project) => ({
          label: project.projectDisplayName, value: project.projectId,
        })),
        providers: providers.providers.filter((item) => item.available).map((item) => ({
          label: item.provider, value: item.provider,
        })),
      };
    },
  });
  const models = useQuery({
    queryKey: ["project-model", host.id, "models", provider, projectId],
    enabled: Boolean(provider),
    queryFn: async () => {
      const result = await paseo.providers.listModels(provider);
      if (result.error) throw new Error(result.error);
      return (result.models ?? []).filter((item) => item.isSelectable !== false).map((item) => ({
        label: item.label, value: item.id,
      }));
    },
  });

  async function save(remove: boolean) {
    if (settings.status !== "ready") return;
    const projects = { ...settings.values.projects };
    if (remove) delete projects[projectId];
    else projects[projectId] = { provider, model };
    if (await settings.save({ projects }, settings.revision)) setSelection(undefined);
  }

  const configuredProjects = settings.status === "ready" ? settings.values.projects : {};

  return (
    <SettingsSection title="Project model">
      <SettingsCard>
        <SettingsRow label="Provider and model for new agents" hint="Applies when starting a new agent. Change the saved pair here to use a different model." />
        <SettingsSelect label="Project" value={projectId} options={catalog.data?.projects ?? []}
          error={catalog.error?.message} disabled={settings.saving}
          onValueChange={(id) => { setProjectId(id); setSelection(undefined); }} />
        <SettingsSelect label="Provider" value={provider} options={catalog.data?.providers ?? []}
          disabled={!projectId || settings.saving}
          onValueChange={(value) => setSelection({ provider: value, model: "" })} />
        <SettingsSelect label="Model" value={model} options={models.data ?? []}
          error={models.error?.message} disabled={!provider || models.isPending || settings.saving}
          onValueChange={(value) => setSelection({ provider, model: value })} />
        <SettingsAction label="Default for this project" actionLabel="Save"
          error={settings.saveError ?? ("error" in settings ? settings.error : null)}
          disabled={settings.status !== "ready" || settings.saving || !projectId
            || !catalog.data?.providers.some((option) => option.value === provider)
            || !models.data?.some((option) => option.value === model)}
          onPress={() => void save(false)} />
        {saved && <SettingsAction label="Remove project default" actionLabel="Remove"
          disabled={settings.saving} onPress={() => void save(true)} />}
      </SettingsCard>
      {Object.keys(configuredProjects).length > 0 && (
        <SettingsSection title="Saved project models">
          <SettingsCard>
            {Object.entries(configuredProjects).map(([id, rule]) => (
              <SettingsAction
                key={id}
                label={catalog.data?.projects.find((option) => option.value === id)?.label ?? id}
                hint={`${rule.provider} / ${rule.model}`}
                actionLabel="Edit"
                disabled={settings.saving}
                onPress={() => { setProjectId(id); setSelection(undefined); }}
              />
            ))}
          </SettingsCard>
        </SettingsSection>
      )}
    </SettingsSection>
  );
}

// Paseo mounts the project picker and the model picker in separate extension points.
const openProjects = new Map<string, { id: string | null }>();
const projectListeners = new Set<() => void>();

function subscribeToProjects(listener: () => void) {
  projectListeners.add(listener);
  return () => { projectListeners.delete(listener); };
}

function publishProject(hostId: string, projectId: string | null) {
  const entry = { id: projectId };
  openProjects.set(hostId, entry);
  projectListeners.forEach((listener) => listener());
  return () => {
    if (openProjects.get(hostId) !== entry) return;
    openProjects.delete(hostId);
    projectListeners.forEach((listener) => listener());
  };
}

function ApplyWorkspaceModel({ host }: { host: { id: string } }) {
  const composer = useComposer();
  const currentComposer = useRef(composer);
  currentComposer.current = composer;
  const settings = useSettings(preferences);
  const projectId = useSyncExternalStore(
    subscribeToProjects,
    () => openProjects.get(host.id)?.id ?? null,
  );
  const rule = projectId && settings.status === "ready" ? settings.values.projects[projectId] : undefined;
  const provider = rule?.provider;
  const model = rule?.model;

  useEffect(() => {
    if (composer.context !== "new-workspace" || !projectId || !provider || !model) return;

    let cancelled = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    function isCurrent() {
      return !cancelled && openProjects.get(host.id)?.id === projectId;
    }

    async function apply(attempt: number) {
      if (!isCurrent() || !provider || !model) return;
      const draft = currentComposer.current;
      try {
        if (draft.agent.provider !== provider) {
          await draft.setProvider(provider);
          if (!isCurrent()) return;
          await currentComposer.current.setModel(model);
        } else if (draft.agent.model !== model) {
          await draft.setModel(model);
        }
      } catch {
        // Provider discovery can still be running when the workspace form opens.
        if (isCurrent() && attempt < 8) retry = setTimeout(() => void apply(attempt + 1), 250);
      }
    }

    void apply(0);
    return () => {
      cancelled = true;
      if (retry !== undefined) clearTimeout(retry);
    };
  }, [composer.context, host.id, projectId, provider, model]);

  return null;
}

function ProjectModelNotice({ openSettings }: { openSettings: () => void }) {
  const { host, project } = useNewWorkspace();
  const projectId = project?.id ?? null;
  useEffect(() => publishProject(host.id, projectId), [host.id, projectId]);
  const settings = useSettings(preferences);
  const rule = project && settings.status === "ready" ? settings.values.projects[project.id] : undefined;
  if (!rule) return null;
  return <Action title={`Starts with ${rule.provider} / ${rule.model}`} icon="Lock"
    onPress={openSettings} />;
}

export default function contribute(client: PluginClientContext) {
  const removeSettings = client.addSettingsScreen({
    id: "project-model", title: "Project model", icon: "Lock", Component: Settings,
  });
  const removeNotice = client.addNewWorkspaceItem({
    id: "project-model",
    Component: () => <ProjectModelNotice openSettings={() => client.openSettings("project-model")} />,
  });
  const removeComposer = client.addComposerItem({
    id: "apply-project-model", Component: ApplyWorkspaceModel,
  });
  return () => { removeComposer(); removeNotice(); removeSettings(); };
}
