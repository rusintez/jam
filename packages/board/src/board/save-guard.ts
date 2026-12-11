export const shouldSkipCloudSave = (
  serialized: string,
  lastSaved: string,
  inFlight: boolean,
  pending: boolean,
) => serialized === lastSaved && !inFlight && !pending;
