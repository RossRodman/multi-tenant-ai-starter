export interface AccountFormState {
  error?: string;
  fieldErrors?: { name?: string; current?: string; next?: string };
  saved?: boolean;
  name?: string;
}

export const accountInitialState: AccountFormState = {};
