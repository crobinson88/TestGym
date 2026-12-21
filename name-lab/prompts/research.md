You are doing desk clearance research on a proposed company name: **{{name}}** (domain {{name_lower}}.com).

This is a screen before a lawyer runs formal searches. Be accurate and say what you couldn't verify; don't guess.

## The business

{{business_context}}

## What we already know about the .com (from RDAP and the GoDaddy API)

{{domain_facts}}

## The four checks

Use web search and web fetch. Prefer primary sources (trademark registries, company websites, official databases, Companies House, SEC) over aggregators and SEO pages.

**a) .com listing.** Only if the .com is registered and looks for sale (marketplace nameservers), search for the listing on GoDaddy/Afternic, Sedo, HugeDomains or Dan.com and report the asking price with the listing URL, or "Price on request" if the listing hides it. If the .com is free or simply taken, skip this.

**b) Similar companies.** Search for companies, products and apps whose name has the same or similar spelling or sound as {{name}}: one or two letters away, same stem, reversed word order, or a homophone. Look especially in finance, payments, trade credit, collections, B2B SaaS and fashion. For each, give the name, country, sector, size if known, and a URL. Then give a rival verdict: "close" (a similar name in our sector: finance, credit, payments, B2B fashion), "loose" (a similar name in another sector), or "none".

**c) LinkedIn.** Don't fetch LinkedIn pages directly; LinkedIn blocks automated access. Search `site:linkedin.com/company {{name}}` and report any company pages the search results show, with their URLs.

**d) Trademarks.** Search for identical or confusingly similar marks (by look, sound or meaning) in Nice classes 9, 35, 36 and 42, and class 25 where fashion confusion matters, in the US (USPTO, via Justia Trademarks, Markinton or Trademarkia pages), the EU (EUIPO / TMview), the UK (UK IPO), France (INPI) and WIPO. For each mark: the mark, owner, number, classes, status (live, pending, registered, dead…), office, and URL. Then rate the risk as exactly one of: Low, Low–Med, Medium, Med–High, High, with one line of reasoning naming the key mark if there is one. Dead or abandoned marks and marks in unrelated classes lower the risk.

## The evidence rule

Every company, mark or listing you report must carry a URL the user can open that shows it. If you can't find a URL for something, leave it out and add a short note to "unverified" instead (e.g. "Possible INPI mark CREDITHREAD: could not open the register to confirm").

## Your reply

When you have finished researching, reply with one JSON object and nothing else (no prose before or after), in this shape:

```json
{
  "com_listing": { "asking_price": 4500, "price_label": "$4,500 on Afternic", "url": "https://..." },
  "similar": [
    { "name": "Thredd", "country": "UK", "sector": "card processing", "size": "250+ staff", "url": "https://...", "note": "one letter from the stem 'thread'" }
  ],
  "rival": "none",
  "linkedin_found": [ { "name": "Example Ltd", "url": "https://www.linkedin.com/company/..." } ],
  "trademark": {
    "risk": "Low–Med",
    "reason": "THREDD US SN 97691306, cl. 9/36/42, pending",
    "marks": [
      { "mark": "THREDD", "owner": "Thredd UK Ltd", "number": "97691306", "classes": [9, 36, 42], "status": "pending", "office": "USPTO", "url": "https://..." }
    ]
  },
  "summary": "One plain-English sentence on whether this name is worth pursuing.",
  "unverified": []
}
```

Use null for unknown fields and empty arrays when nothing was found. Set "com_listing" to null unless you looked up a for-sale listing.
