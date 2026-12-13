/* Store configuration. The owner edits ONLY this file to open online checkout.
   Paste the hosted checkout URL (from Polar, Dodo Payments or Gumroad) between the quotes.
   Empty string = that button sends the visitor to contact.html?product=<id> (manual order).
   Steps: docs/OWNER-STORE-SETUP.md. Prices shown on the pages are plain text in
   src/sections/software-*.html and must match the product prices set in the provider. */
window.PM_STORE = {
  provider: "polar",
  currency: "USD",
  products: {
    "pack-hvac": "",
    "pack-plumbing": "",
    "pack-electrical": "",
    "pack-fire": "",
    "pro-monthly": "",
    "pro-annual": "",
    "team-annual": ""
  }
};
