import apiClient from '../../../services/apiClient.js';
export async function fetchPurchasesOverviewRequest(){const {data}=await apiClient.get('/purchases/overview');return data.data;}
export async function fetchPurchasesRequest(params={}){const {data}=await apiClient.get('/purchases',{params});return data.data;}
export async function fetchPurchaseRequest(id){const {data}=await apiClient.get(`/purchases/${id}`);return data.data;}
export async function createPurchaseRequest(payload){const {data}=await apiClient.post('/purchases',payload);return data.data;}
export async function updatePurchaseStatusRequest(id,purchaseStatus){const {data}=await apiClient.patch(`/purchases/${id}/status`,{purchaseStatus});return data.data.purchase;}
export async function receivePurchaseRequest(id,payload,idempotencyKey){const {data}=await apiClient.post(`/purchases/${id}/receive`,payload,{headers:{'Idempotency-Key':idempotencyKey}});return data.data||data;}
export async function recordPurchasePaymentRequest(id,payload,idempotencyKey){const {data}=await apiClient.post(`/purchases/${id}/payments`,payload,{headers:{'Idempotency-Key':idempotencyKey}});return data.data||data;}
