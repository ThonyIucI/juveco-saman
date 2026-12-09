import type { IProjectSupplies, IPurchaseInput, ISupplyInput } from "@juveco/shared/supplies";

import { apiRequest } from "@/lib/api";

/* Cada cambio devuelve la pestaña entera: lo que falta depende de todo lo demás. */

export const getProjectSuppliesRequest = (projectId: string, signal?: AbortSignal) =>
  apiRequest<IProjectSupplies>(`/projects/${projectId}/supplies`, { signal });

export const createSupplyRequest = (projectId: string, payload: ISupplyInput) =>
  apiRequest<IProjectSupplies>(`/projects/${projectId}/supplies`, { method: "POST", body: payload });

export const updateSupplyRequest = (id: string, payload: ISupplyInput) =>
  apiRequest<IProjectSupplies>(`/supplies/${id}`, { method: "PATCH", body: payload });

export const deleteSupplyRequest = (id: string) => apiRequest<IProjectSupplies>(`/supplies/${id}`, { method: "DELETE" });

export const createPurchaseRequest = (projectId: string, payload: IPurchaseInput) =>
  apiRequest<IProjectSupplies>(`/projects/${projectId}/purchases`, { method: "POST", body: payload });

export const updatePurchaseRequest = (id: string, payload: IPurchaseInput) =>
  apiRequest<IProjectSupplies>(`/purchases/${id}`, { method: "PATCH", body: payload });

export const deletePurchaseRequest = (id: string) =>
  apiRequest<IProjectSupplies>(`/purchases/${id}`, { method: "DELETE" });
