export const DIAL_CODES = [
  { iso2: "NP", name: "Nepal", dial: "+977", flag: "🇳🇵", example: "98XXXXXXXX", len: [10] },
  { iso2: "IN", name: "India", dial: "+91", flag: "🇮🇳", example: "98XXXXXXXX", len: [10] },
  { iso2: "BD", name: "Bangladesh", dial: "+880", flag: "🇧🇩", example: "17XXXXXXXX", len: [10] },
  { iso2: "NG", name: "Nigeria", dial: "+234", flag: "🇳🇬", example: "80XXXXXXXX", len: [10] },
  { iso2: "PK", name: "Pakistan", dial: "+92", flag: "🇵🇰", example: "30XXXXXXXX", len: [10] },
  { iso2: "LK", name: "Sri Lanka", dial: "+94", flag: "🇱🇰", example: "77XXXXXXX", len: [9] },
  { iso2: "GH", name: "Ghana", dial: "+233", flag: "🇬🇭", example: "24XXXXXXX", len: [9] },
  { iso2: "GB", name: "United Kingdom", dial: "+44", flag: "🇬🇧", example: "7XXXXXXXXX", len: [10] },
] as const;
export type DialCode = (typeof DIAL_CODES)[number];
