import { api } from "@/lib/api";

const organizationApi = api.injectEndpoints({
  endpoints: (build) => ({
    getOrganization: build.query({
      query: () => "organization",
      providesTags: [{ type: "Organization", id: "CURRENT" }],
      keepUnusedDataFor: 600,
    }),
    updateOrganization: build.mutation({
      query: (body) => ({
        url: "organization",
        method: "PUT",
        body,
      }),
      invalidatesTags: [{ type: "Organization", id: "CURRENT" }],
    }),
  }),
  overrideExisting: false,
});

export const { useGetOrganizationQuery, useUpdateOrganizationMutation } = organizationApi;
