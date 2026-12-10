import type { IProjectSupplies, IPurchaseInput, IPurchaseResource, ISupplyInput } from "@juveco/shared/supplies";

import { apiRequest } from "@/lib/api";

/* Presupuesto: cada cambio devuelve la pestaña entera, porque lo que falta depende de todo lo demás. */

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

/* Compras de una actividad: cada cambio devuelve todas las de la actividad. */

export const listActivityPurchasesRequest = (activityId: string, signal?: AbortSignal) =>
  apiRequest<IPurchaseResource[]>(`/activities/${activityId}/purchases`, { signal });

export const createActivityPurchaseRequest = (activityId: string, payload: IPurchaseInput) =>
  apiRequest<IPurchaseResource[]>(`/activities/${activityId}/purchases`, { method: "POST", body: payload });

export const updateActivityPurchaseRequest = (activityId: string, purchaseId: string, payload: IPurchaseInput) =>
  apiRequest<IPurchaseResource[]>(`/activities/${activityId}/purchases/${purchaseId}`, {
    method: "PATCH",
    body: payload,
  });

export const deleteActivityPurchaseRequest = (activityId: string, purchaseId: string) =>
  apiRequest<IPurchaseResource[]>(`/activities/${activityId}/purchases/${purchaseId}`, { method: "DELETE" });
