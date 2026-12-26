import { createAuth } from "@kiroku/auth";
import { createDb } from "@kiroku/db";

import { ENV } from "./env.server";
import { deleteUserMedia } from "./storage";

export const db = createDb(ENV);
export const auth = createAuth(ENV, db, [], deleteUserMedia);
