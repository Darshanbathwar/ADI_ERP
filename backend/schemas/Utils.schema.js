import { z } from "zod";

export const countrySchema = z.array(
    z.object({
        id: z.number(),                   // Matches Postgres 'id'
        name: z.string(),                 // Matches Postgres 'name'
        iso2: z.string().length(2),       // Matches Postgres 'iso2'
        phonecode: z.string()             // Matches Postgres 'phonecode'
    })
);

export const stateSchema = z.array(
    z.object({
        id: z.number(),                   // Matches Postgres 'id'
        name: z.string(),                 // Matches Postgres 'name'
        country_id: z.number()            // Matches Postgres 'country_id'
    })
);

export const citySchema = z.array(
    z.object({
        id: z.number(),                   // Matches Postgres 'id'
        name: z.string(),                 // Matches Postgres 'name'
        state_id: z.number()              // Matches Postgres 'state_id'
    })
);