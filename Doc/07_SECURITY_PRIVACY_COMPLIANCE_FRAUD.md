# 07 --- Security, Privacy, Compliance and Fraud Controls

**Product:** AARISE ONE Ads\
**Version:** 1.0\
**Status:** Control framework; legal counsel and security review
required

## 1. Security objectives

-   Protect advertiser, publisher, audience and financial data.
-   Prevent cross-tenant access.
-   Prevent unauthorized ad inventory and account use.
-   Protect campaign budgets and financial postings.
-   Reduce malicious creatives and destinations.
-   Detect and investigate invalid traffic.
-   Maintain auditable administrative actions.
-   Minimize data collection and retention.

## 2. Threat model

Threat actors include: - compromised advertiser accounts - fake
advertisers - malicious publishers - click/impression fraud operators -
bots and automated traffic - malicious creative uploaders - compromised
SDK/API keys - insider misuse - payment fraud and chargeback abuse -
destination/redirect abuse - data scraping and tenant enumeration

## 3. Identity and access controls

-   MFA for staff and privileged users.
-   Strong session management and device/session revocation.
-   Organization-scoped RBAC.
-   Least privilege.
-   Separate staff roles for moderation, finance and fraud.
-   Step-up authentication for payouts, refunds and sensitive changes.
-   Approval workflow for high-risk manual adjustments.
-   Periodic access review.
-   Emergency account suspension.
-   Audit log for privileged access.

## 4. Application and API security

-   OWASP-aligned secure development.
-   TLS everywhere.
-   WAF and DDoS protection.
-   Input validation and output encoding.
-   CSRF protection for cookie-based management sessions.
-   Secure CORS policy.
-   Rate limits and abuse quotas.
-   Request body and upload size limits.
-   Parameterized database access.
-   SSRF protection for URL scanners.
-   Safe redirect handling.
-   Content Security Policy guidance for SDK.
-   Dependency and container scanning.
-   Secret management and rotation.
-   No secrets in browser SDK or mobile app binaries.
-   Signed webhooks and replay protection.

## 5. Creative and destination security

-   Allowlist MIME types and formats.
-   Validate file signatures, not only extensions.
-   Malware scan uploaded assets.
-   Re-encode images where appropriate.
-   Strip unsafe metadata.
-   Do not accept arbitrary HTML/JavaScript creatives in MVP.
-   Scan destination URLs and redirect chains.
-   Detect domain mismatch and deceptive redirects.
-   Review landing page availability and content.
-   Block malicious downloads, phishing and unsafe experiences.
-   Recheck destinations periodically and on complaints.

## 6. Privacy-by-design

The network should begin with contextual advertising and limited,
purpose-specific signals.

Controls: - data inventory and purpose register - data minimization -
clear privacy notice - consent/preferences where required - regional
privacy signal handling - retention and deletion schedules - subject
request workflow - access logging - processor/vendor review -
cross-border transfer assessment - sensitive data restrictions - privacy
incident response

Do not use: - private IWin exam answers - student readiness
ranks/scores - private academic progress - sensitive personal
information - inferred sensitive traits - covert fingerprinting to
bypass user choices

IP addresses and device signals can be personal data in some contexts.
If used for security, fraud or coarse geolocation, define purpose,
access, minimization and retention.

## 7. India and international compliance workstream

Legal review must identify the operating entity, markets, roles and
obligations. Areas to assess include: - India's Digital Personal Data
Protection Act, 2023 and applicable rules/commencement. - Information
Technology Act and applicable rules. - Consumer protection and
misleading advertisement requirements. - ASCI advertising standards. -
GST, invoicing, withholding and accounting. - Payment
aggregator/provider terms and KYC. - Cross-border payments and foreign
exchange controls. - GDPR/UK GDPR where applicable. - US state privacy
and advertising rules where applicable. - Children's privacy/advertising
restrictions. - Sanctions and prohibited-party screening. - Local ad
category restrictions.

This list is not a legal opinion or complete jurisdictional analysis. Do
not activate a country until counsel and payment/tax teams approve the
market matrix.

## 8. Advertising policy

Create a versioned policy taxonomy: - prohibited - restricted - allowed
with additional evidence - allowed

Review categories such as: - financial products and investment claims -
health and medical claims - political/social issue advertising -
gambling and betting - alcohol, tobacco and nicotine - adult content -
weapons and dangerous goods - crypto and high-risk financial products -
employment and education claims - government services and exam-selection
guarantees - children/age-sensitive content

Rules vary by country and platform. Some categories may be excluded
entirely from initial launch.

## 9. Fraud and invalid traffic controls

### Publisher-side risks

-   bot traffic
-   incentivized or purchased traffic
-   hidden/stacked ads
-   auto-refresh abuse
-   ad stuffing
-   fake domains/apps
-   misrepresented property ownership
-   click farms
-   forced redirects

### Advertiser-side risks

-   fake identity
-   stolen payment methods
-   malicious destinations
-   misleading claims
-   budget abuse
-   chargeback abuse

### Controls

-   property ownership verification
-   traffic source and quality review
-   rate and velocity monitoring
-   event deduplication
-   signed delivery tokens
-   placement geometry/visibility checks where supported
-   anomaly detection
-   device/network risk indicators where lawful
-   campaign spend limits
-   payment risk checks
-   publisher quality scoring
-   advertiser verification
-   human review and appeals
-   financial holds and adjustments under published terms

Do not promise perfect fraud prevention. Maintain evidence and an
explainable review process.

## 10. Incident response

Define severity levels and runbooks for: - data breach - account
takeover - malicious creative - payment fraud - publisher traffic
fraud - event pipeline loss/lag - incorrect billing - payout
misdirection - ad serving outage - privacy/consent failure

Every incident should have: - incident commander - timeline - affected
systems/tenants - containment actions - customer/regulatory notification
assessment - evidence preservation - recovery - root-cause analysis -
corrective actions

## 11. Vendor and third-party risk

Review: - payment gateways - payout providers - hosting/cloud -
CDN/WAF - email/SMS - identity/KYC providers - malware/URL scanning -
analytics vendors - support tooling

Assess data location, subprocessors, security certifications, breach
terms, service levels, exit plan and contractual responsibilities.

## 12. Security launch gates

-   threat model approved
-   penetration test completed and critical/high findings resolved or
    formally accepted
-   tenant isolation tests passed
-   MFA and privileged access configured
-   secrets and key rotation configured
-   webhook verification tested
-   backup/restore test passed
-   incident runbooks approved
-   privacy notice and consent implementation reviewed
-   data retention/deletion rules approved
-   creative and destination moderation operational
-   fraud investigation workflow staffed
-   country and category enablement approved
