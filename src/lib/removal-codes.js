// src/lib/removal-codes.js
// The take-down vocabulary, as pure data so both the admin UI (client) and the
// server code that writes rows and sends mail read the same list. Full wording
// lives in src/lib/listing-removal.js.

export const REMOVAL_CODES = [
  { value: "PHOTO_THEFT", label: "Photos taken from another listing" },
  { value: "FAKE_LISTING", label: "Car does not exist" },
  { value: "PROHIBITED_ITEM", label: "Prohibited or unsafe to sell" },
  { value: "MISLEADING_PRICE", label: "Price not genuine" },
  { value: "SELLER_UNRESPONSIVE", label: "Seller stopped answering buyers" },
  { value: "DUPLICATE_LISTING", label: "Duplicate of another listing" },
  { value: "DOCUMENTS_MISMATCH", label: "Documents did not match the car" },
  { value: "ACCOUNT_SUSPENDED", label: "Seller account suspended" },
  { value: "POLICY_OTHER", label: "Broke the listing rules" },
];

// A report reason is not a removal code, but the straight cases map one to one
// and an admin should not have to re-pick what the buyer already told us.
export function defaultCodeForReason(reportReason) {
  switch (reportReason) {
    case "STOLEN_PHOTOS":
      return "PHOTO_THEFT";
    case "FAKE_LISTING":
      return "FAKE_LISTING";
    case "PROHIBITED_ITEM":
      return "PROHIBITED_ITEM";
    case "SCAM":
      return "FAKE_LISTING";
    case "SELLER_UNRESPONSIVE":
      return "SELLER_UNRESPONSIVE";
    case "ALREADY_SOLD":
      return "DUPLICATE_LISTING";
    default:
      return "POLICY_OTHER";
  }
}
