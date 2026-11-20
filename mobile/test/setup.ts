/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories run before imports, so they require */
// Native modules the screens use, replaced for jest.
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
