# Project model for Paseo

Save a provider and model for each Paseo project. On desktop, the New workspace form preselects the saved pair. The Paseo host also applies the rule when a new agent starts, including agents created in worktrees.

## Install

Requires Paseo 0.20.2 or newer and a Paseo host with plugins enabled. The host needs Git access to this repository.

```sh
paseo plugin install git:paulnroll/paseo-project-model
```

Open **Settings → Plugins → Project model**, choose a project, provider, and model, and select **Save**. **Saved project models** lists the rules on that host. Projects without a rule use Paseo's normal selection. Change or remove the saved pair to start future agents with a different provider or model. Existing sessions keep their own configuration.

On mobile, automatic selection in the form depends on whether Paseo has mounted the composer controls. The host still applies the saved rule at launch.

## Development

```sh
npm ci
npm run typecheck
```
