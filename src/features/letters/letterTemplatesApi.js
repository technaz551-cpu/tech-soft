import { api } from "@/lib/api";

const letterTemplatesApi = api.injectEndpoints({
  endpoints: (build) => ({
    getLetterTemplates: build.query({
      query: () => "letter-templates",
      providesTags: [{ type: "LetterTemplate", id: "LIST" }],
      keepUnusedDataFor: 600,
    }),
    updateLetterTemplate: build.mutation({
      query: (body) => ({
        url: "letter-templates",
        method: "PUT",
        body,
      }),
      invalidatesTags: [{ type: "LetterTemplate", id: "LIST" }],
    }),
  }),
  overrideExisting: false,
});

export const { useGetLetterTemplatesQuery, useUpdateLetterTemplateMutation } = letterTemplatesApi;
