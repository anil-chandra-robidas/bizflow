import apiClient from '../../../services/apiClient.js';
export async function fetchSuppliersRequest(params={}){const {data}=await apiClient.get('/suppliers',{params});return data.data;}
export async function fetchSupplierRequest(id){const {data}=await apiClient.get(`/suppliers/${id}`);return data.data;}
export async function createSupplierRequest(payload){const {data}=await apiClient.post('/suppliers',payload);return data.data.supplier;}
export async function updateSupplierRequest(id,payload){const {data}=await apiClient.put(`/suppliers/${id}`,payload);return data.data.supplier;}
export async function archiveSupplierRequest(id){const {data}=await apiClient.delete(`/suppliers/${id}`);return data.data;}
