// Client and auth
export { createApiClient, extractError, ApiError, USER_AGENT, type ApiClient } from "./client.js";
export { resolveAuth, readConfigFile, writeConfigFile, deleteConfigFile, type AuthConfig } from "./auth.js";

// Orgs
export { listOrgs, deleteOrg } from "./commands/orgs.js";

// Projects
export {
  listProjects,
  createProject,
  updateProject,
  getProject,
  deleteProject,
  getProjectRefs,
  listProjectScorecards,
  getProjectBudget,
  rotateWebhookSecret,
} from "./commands/projects.js";

// Languages
export { listLanguages, getLanguage } from "./commands/languages.js";

// Project languages
export { listProjectLanguages, addProjectLanguage, removeProjectLanguage } from "./commands/project-languages.js";

// Repositories
export {
  listRepositories,
  createRepository,
  updateRepository,
  deleteRepository,
  detectRepository,
  listRepositoryBranches,
  discoverRepository,
  translateRepository,
} from "./commands/repositories.js";

// Patterns
export {
  listPatterns,
  createPattern,
  updatePattern,
  deletePattern,
  reorderPattern,
  bulkCreatePatterns,
  setPatternPathLocale,
  type PatternInput,
  type PatternOptions,
} from "./commands/patterns.js";
export { FILE_FORMATS, type FileFormat } from "./file-formats.js";

// Glossaries (org-level resource)
export {
  listGlossaries,
  createGlossary,
  getGlossary,
  renameGlossary,
  deleteGlossary,
  listGlossaryEntries,
  addGlossaryEntry,
  editGlossaryEntry,
  deleteGlossaryEntryById,
  type AddGlossaryEntryBody,
  type EditGlossaryEntryBody,
} from "./commands/glossaries.js";

// Style guides and contexts (org-level Assets)
export {
  listAssets,
  createAsset,
  getAsset,
  renameAsset,
  deleteAsset,
  putAssetText,
  deleteAssetText,
  type AssetType,
  type AssetScope,
  type CreateAssetBody,
  type PutAssetTextBody,
} from "./commands/assets.js";

// Glossary, project-scoped (deprecated: use the glossaries functions)
export {
  listGlossary,
  createGlossaryEntry,
  deleteGlossaryEntry,
  bulkCreateGlossaryEntries,
  previewGlossaryImport,
} from "./commands/glossary.js";

// Style guides, project-scoped (deprecated: use the Asset functions)
export {
  listStyleGuides,
  upsertStyleGuide,
  deleteStyleGuide,
  generateStyleGuide,
  applyStyleGuide,
  getStyleGuideQuota,
} from "./commands/style-guides.js";

// API keys
export { listApiKeys, createApiKey, revokeApiKey } from "./commands/api-keys.js";

// Members
export { listMembers, inviteMember, removeMember } from "./commands/members.js";

// Jobs
export {
  listJobs,
  getJob,
  startJob,
  retryJob,
  getJobStats,
  getQaReport,
  dismissQa,
  undismissQa,
  exportJob,
  exportJobManifest,
  listJobUnits,
  getJobUnit,
  listJobFiles,
  redeliverJob,
} from "./commands/jobs.js";

// Workflows
export {
  previewWorkflowSetup,
  setUpWorkflow,
  setUpUploadWorkflow,
  publishUploadWorkflow,
  setUploadXmlMapping,
  listWorkflows,
  getWorkflow,
  getWorkflowVersion,
  setWorkflowLanguages,
  startWorkflowRun,
  getWorkflowRun,
  listWorkflowRuns,
  summariseWorkflowRun,
  type WorkflowSetupBody,
  type GithubWorkflowSetupBody,
  type GitlabWorkflowSetupBody,
  type WorkflowSetupPattern,
  type WorkflowImportMode,
  type StartWorkflowRunBody,
  type RunDelivery,
  type WorkflowRun,
  type UploadSetupBody,
  type XmlMapping,
} from "./commands/workflows.js";

// Namespaces
export { listNamespaces, updateNamespace, deleteNamespace } from "./commands/namespaces.js";

// Translation memories (org-level resource)
export {
  listTranslationMemories,
  createTranslationMemory,
  getTranslationMemory,
  renameTranslationMemory,
  deleteTranslationMemory,
  listTranslationMemoryEntries,
  deleteTranslationMemoryEntryById,
  clearTranslationMemory,
  countTranslationMemoryEntries,
  freshCountTranslationMemoryEntries,
} from "./commands/translation-memories.js";

// Translation memory, project-scoped (deprecated compatibility layer)
export {
  PROJECT_TM_DEPRECATION,
  listTranslationMemory,
  deleteTranslationMemoryEntry,
  countTranslationMemory,
  freshCountTranslationMemory,
  clearProjectTranslationMemory,
} from "./commands/translation-memory.js";

// Billing
export { getBalance, getLedger } from "./commands/billing.js";

// GitHub
export {
  startGithubInstall,
  pollGithubInstallStatus,
  listGithubInstallations,
  listGithubRepos,
  listGithubBranches,
  detectGithubRepo,
  previewGithubXmlMapping,
} from "./commands/github.js";

// GitLab
export {
  startGitlabInstall,
  pollGitlabInstallStatus,
  listGitlabConnections,
  deleteGitlabConnection,
  listGitlabProjects,
  listGitlabProjectBranches,
  detectGitlabProject,
  previewGitlabXmlMapping,
} from "./commands/gitlab.js";
