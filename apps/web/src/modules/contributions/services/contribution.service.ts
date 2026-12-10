import type { IArticleInput, IArticleResource } from "@juveco/shared/articles";
import type { IContributionInput, IContributionResource } from "@juveco/shared/contributions";
import type { IOrganizationInput, IOrganizationResource } from "@juveco/shared/organizations";

import { apiRequest } from "@/lib/api";

/** Sin actividad, los del proyecto en general; con ella, solo los de esa actividad. */
export const listContributionsRequest = (projectId: string, activityId: string | null, signal?: AbortSignal) =>
  apiRequest<IContributionResource[]>(
    `/projects/${projectId}/contributions${activityId ? `?activityId=${encodeURIComponent(activityId)}` : ""}`,
    { signal },
  );

export const createContributionRequest = (projectId: string, payload: IContributionInput) =>
  apiRequest<IContributionResource>(`/projects/${projectId}/contributions`, { method: "POST", body: payload });

export const updateContributionRequest = (id: string, payload: IContributionInput) =>
  apiRequest<IContributionResource>(`/contributions/${id}`, { method: "PATCH", body: payload });

export const deleteContributionRequest = (id: string) =>
  apiRequest<{ id: string }>(`/contributions/${id}`, { method: "DELETE" });

export const listArticlesRequest = (signal?: AbortSignal) => apiRequest<IArticleResource[]>("/articles", { signal });

export const createArticleRequest = (payload: IArticleInput) =>
  apiRequest<IArticleResource>("/articles", { method: "POST", body: payload });

export const updateArticleRequest = (id: string, payload: IArticleInput) =>
  apiRequest<IArticleResource>(`/articles/${id}`, { method: "PATCH", body: payload });

export const listOrganizationsRequest = (signal?: AbortSignal) =>
  apiRequest<IOrganizationResource[]>("/organizations", { signal });

export const listUserOrganizationsRequest =(userId: string, signal?: AbortSignal) =>
  apiRequest<IOrganizationResource[]>(`/users/${userId}/organizations`, { signal });

export const createOrganizationRequest = (userId: string, payload: IOrganizationInput) =>
  apiRequest<IOrganizationResource>(`/users/${userId}/organizations`, { method: "POST", body: payload });

export const updateOrganizationRequest = (id: string, payload: IOrganizationInput) =>
  apiRequest<IOrganizationResource>(`/organizations/${id}`, { method: "PATCH", body: payload });

export const deleteOrganizationRequest = (id: string) =>
  apiRequest<{ id: string }>(`/organizations/${id}`, { method: "DELETE" });
