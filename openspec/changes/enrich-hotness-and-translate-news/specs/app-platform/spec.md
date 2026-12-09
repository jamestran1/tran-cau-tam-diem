# Spec Delta

## MODIFIED Requirements

### Requirement: Provider credentials stay server-side
External provider credentials (both football data API keys and LLM translation API keys) SHALL never be included in any asset, API response, log message, or bundle delivered to the browser; all external provider requests SHALL be issued by the server tier.

#### Scenario: Inspecting the browser traffic
- **WHEN** a user loads any page (including translated news feeds or the in-app article reader) and inspects network traffic
- **THEN** neither the football data API key nor the translation LLM API key is present in requests, responses, or static assets

### Requirement: Free-tier rate-limit safety
The server tier SHALL cache football data responses (including auxiliary domestic league standings used for Champions League hotness) and LLM translation outputs so that normal user traffic stays within free-tier request and token limits, and SHALL serve cached or fallback data rather than failing when a limit is hit.

#### Scenario: Burst of concurrent page loads
- **WHEN** many users load pages within one minute
- **THEN** football data and translation provider request volume stays within configured free-tier budgets and users receive cached responses

#### Scenario: Repeated reads of the same translated article
- **WHEN** multiple users open the same foreign-language news feed or translated article within the cache lifetime
- **THEN** the translation provider is invoked once and subsequent reads are served from the server cache
