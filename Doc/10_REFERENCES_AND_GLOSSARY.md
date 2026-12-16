# 10 --- References, Glossary and Open Decisions

**Product:** AARISE ONE Ads\
**Version:** 1.0

## 1. Reference products and standards

These references informed product patterns and technical considerations.
AARISE ONE Ads should adopt relevant industry concepts, not copy
proprietary user interfaces or undocumented behaviour.

### Google Ad Manager --- network setup

Explains a structured setup process: gather requirements, map inventory,
configure/test delivery and transition to live requests.

https://support.google.com/admanager/answer/6013048

### Google Ad Manager --- core elements

Describes inventory/ad units, ad tags, orders, line items, creatives and
serving. These concepts inform our inventory and campaign model.

https://support.google.com/admanager/answer/6012282

### Google Ad Manager --- advertising workflow

Describes defining inventory, adding tags, creating orders/line items,
delivering campaigns and reporting.

https://support.google.com/admanager/answer/6022000

### Google AdMob mediation

Explains app mediation and serving ads from multiple demand sources.
Relevant to future mobile monetization and mediation planning.

https://developers.google.com/admob/android/mediation

### IAB Tech Lab --- ads.txt and app-ads.txt

Supply-chain transparency mechanisms allowing publishers to declare
authorized sellers of their inventory. Relevant to a mature external
publisher network.

https://iabtechlab.com/ads.txt/

### IAB Tech Lab --- sellers.json

Allows buyers to identify entities selling or reselling advertising
inventory. Relevant when the network introduces intermediaries or
programmatic demand.

https://iabtechlab.com/sellers-json/

### Google Ads destination requirements

Useful reference for reviewing whether ad destinations work, match the
advertised destination and provide a safe, useful user experience.

https://support.google.com/adspolicy/answer/6368661

### IAB OpenRTB specification

Relevant to future programmatic/auction-based integrations. It is not
required for the first rules-based direct network release.

https://iabtechlab.com/standards/openrtb/

## 2. Source-derived requirements from the IWin proposal

The original IWin product vision proposed: - independent advertiser
registration - banner/image, video, text, native and sponsored listing
formats - separate Student Portal and Institute Portal destinations -
CPC, CPM, fixed placement and sponsored listing pricing - advertiser
review and campaign approval - payment after approval - campaign
reports - clear Sponsored/Advertisement labels - complaints and
pause/remove controls - no ads in active mock tests and OMR screens - no
intrusive ads inside AI Tutor answers - future external publisher
network

AARISE ONE Ads expands this into a general-purpose independent network.
The IWin proposal remains relevant for the IWin first-party publisher
integration and its no-ad zones.

## 3. Glossary

  -----------------------------------------------------------------------
  Term                                Meaning
  ----------------------------------- -----------------------------------
  Advertiser                          Person/company paying to promote an
                                      offer

  Publisher                           Owner/operator of a website or app
                                      displaying ads

  Audience                            People who view or interact with
                                      ads

  Ad network                          Platform connecting advertiser
                                      demand to publisher inventory

  Inventory                           Available advertising opportunities

  Property                            Registered website or mobile app

  Ad unit/placement                   Specific location where an ad can
                                      appear

  Creative                            Actual advertisement asset/content

  Campaign                            Advertiser's configured promotional
                                      activity

  CPC                                 Cost per click

  CPM                                 Cost per thousand impressions

  CTR                                 Click-through rate

  RPM                                 Revenue per thousand impressions

  Fill rate                           Filled eligible ad requests divided
                                      by eligible requests

  eCPM                                Effective revenue/cost per thousand
                                      impressions

  Ad request                          Request for an ad from a publisher
                                      placement

  Impression                          Event meeting the defined
                                      impression criteria

  Viewability                         Whether an ad meets a defined
                                      visibility standard

  Invalid traffic                     Traffic/events that fail the
                                      network's quality/billing rules

  RTB                                 Real-time bidding

  DSP                                 Demand-side platform

  SSP                                 Supply-side platform

  Mediation                           Routing ad requests across multiple
                                      demand sources

  ads.txt                             Publisher declaration of authorized
                                      digital sellers

  app-ads.txt                         App inventory counterpart to
                                      ads.txt

  sellers.json                        Public seller identity transparency
                                      file

  OpenRTB                             IAB protocol for programmatic bid
                                      requests/responses

  Ledger                              Immutable accounting record of
                                      financial movements

  Reservation                         Funds set aside for a campaign

  Reconciliation                      Matching internal records with
                                      provider/bank/event records

  No-fill                             No eligible advertisement returned

  Pacing                              Controlling delivery rate against
                                      budget/time goals
  -----------------------------------------------------------------------

## 4. Open decisions requiring explicit approval

### Commercial and market

1.  Exact first launch countries.
2.  Whether global advertiser registration is allowed at pilot or only
    later.
3.  Initial currencies.
4.  Minimum advertiser deposit and campaign budgets.
5.  Minimum publisher payout.
6.  Revenue share policy and negotiated exceptions.
7.  Refund/cancellation and fixed-placement make-good rules.
8.  Advertiser and publisher contract terms.
9.  Restricted/prohibited categories by country.

### Payments and finance

10. Confirm whether Razorpay supports the actual merchant entity,
    countries, currencies, payment methods and required
    marketplace/payout flows.
11. Whether separate payout provider(s) are required.
12. Merchant-of-record and invoicing model.
13. GST/VAT/sales-tax and withholding treatment.
14. FX accounting and settlement.
15. Chargeback reserves and publisher payout holds.

### Technical

16. Hosting provider and data regions.
17. Queue/event broker.
18. Analytics storage.
19. Authentication provider.
20. Exact ad decision scoring and pacing.
21. Event retention and raw data minimization.
22. SDK measurement and viewability definition.
23. Mobile SDK timing.
24. RTB roadmap and OpenRTB version.
25. Disaster recovery RPO/RTO.

### Operational

26. Who reviews advertisers, publishers, creatives and landing pages?
27. Moderation operating hours and escalation.
28. Fraud investigation and appeals.
29. Support SLAs.
30. Publisher onboarding standards.
31. Advertiser acquisition plan.
32. Pilot cohort and launch capacity.

## 5. Recommended decisions

-   Start with direct campaigns and rules-based selection.
-   Design an auction interface, but do not implement RTB in MVP.
-   Use one user login with separate advertiser/publisher organizations
    and workspaces.
-   Use prepaid advertiser funding.
-   Keep financial ledger immutable.
-   Start with contextual and coarse geographic targeting.
-   Support IWin and a small external publisher cohort in pilot.
-   Enable countries and payout corridors only after legal/provider
    approval.
-   Keep mobile SDK and video as later releases unless the first pilot
    specifically requires them.
-   Keep IWin student and academic data outside the ad network.

## 6. Important implementation warning

This planning pack is not a substitute for: - legal advice -
tax/accounting advice - payment-provider approval - security audit -
final API contracts - final SQL schema - production capacity tests

All country availability, advertising categories, consent requirements,
payments and payouts must be validated before enabling them in
production.
