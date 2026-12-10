Project model saves a provider and model for each project in Paseo. When a project has a saved pair, the daemon applies it before starting a new agent. The New workspace screen displays the pair that will be used.

Choose a project, provider, and model in **Settings → Plugins → Project model**. To use a different model in that project, update or remove the saved pair. Projects without a saved pair follow Paseo's normal selection. The rule applies to new agents in the app, CLI, and integrations that create agents on the same host. It does not change agents that already exist.

Requires Paseo 0.20.2 or newer. Settings are stored on the Paseo host. The plugin reads the workspace's project ID and the host's provider and model lists.
