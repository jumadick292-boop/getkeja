import * as repo from './rental-admin.repository.js';

export type PropertyQuery = {
  search?: string; status?: string; propertyType?: string; city?: string; county?: string; limit: number; offset: number;
};
export type ListingQuery = {
  search?: string; status?: string; propertyId?: string; unitId?: string; city?: string; county?: string; limit: number; offset: number;
};
export type ApplicationQuery = {
  search?: string; status?: string; propertyId?: string; unitId?: string; fromDate?: string; toDate?: string; limit: number; offset: number;
};
export type TenancyQuery = {
  search?: string; status?: string; propertyId?: string; unitId?: string; limit: number; offset: number;
};

export async function overview() {
  return repo.overview();
}
export async function properties(query: PropertyQuery) {
  return repo.properties(query);
}
export async function propertyDetail(id: string) {
  return repo.propertyDetail(id);
}
export async function listings(query: ListingQuery) {
  return repo.listings(query);
}
export async function listingDetail(id: string) {
  return repo.listingDetail(id);
}
export async function applications(query: ApplicationQuery) {
  return repo.applications(query);
}
export async function applicationDetail(id: string) {
  return repo.applicationDetail(id);
}
export async function tenancies(query: TenancyQuery) {
  return repo.tenancies(query);
}
export async function tenancyDetail(id: string) {
  return repo.tenancyDetail(id);
}
