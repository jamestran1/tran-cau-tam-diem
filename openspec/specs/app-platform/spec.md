# app-platform Specification

## Purpose

Owns the cross-cutting platform behavior: the app shell and responsive UI, club and league branding assets, provider credential and rate-limit safety, and the deploy pipeline from GitHub to free hosting.

## Requirements

### Requirement: TypeScript codebase with type-checked CI
The codebase SHALL be TypeScript throughout, and the repository's CI SHALL fail when type-checking, linting, or the production build fails.

#### Scenario: A type error is pushed
- **WHEN** a commit introducing a type error is pushed
- **THEN** CI fails and blocks the change from deploying

### Requirement: Responsive UI in Vietnamese
The app SHALL render a responsive layout usable on mobile and desktop viewports, with UI copy in Vietnamese.

#### Scenario: Opening on a phone
- **WHEN** the app is opened on a small viewport
- **THEN** the layout adapts with no horizontal scrolling of core content

### Requirement: Club crests and league logos everywhere
Every club, league, and match rendered anywhere in the UI SHALL display the official club crest or league logo, and when an image is unavailable the app SHALL render an initials-based badge in club colors as fallback.

#### Scenario: Match list rendering
- **WHEN** a match list is rendered
- **THEN** both clubs' crests and the league's logo appear on each entry

#### Scenario: Crest image missing
- **WHEN** a club's crest image fails to load
- **THEN** an initials badge is rendered in place of the broken image

### Requirement: Provider credentials stay server-side
Football data provider credentials SHALL never be included in any asset, API response, or bundle delivered to the browser; all provider requests SHALL be issued by the server tier.

#### Scenario: Inspecting the browser traffic
- **WHEN** a user loads any page and inspects network traffic
- **THEN** no provider API key is present in requests, responses, or static assets

### Requirement: Free-tier rate-limit safety
The server tier SHALL cache provider responses so that normal user traffic stays within the provider's free-tier request limit, and SHALL serve cached data rather than erroring when the limit is hit.

#### Scenario: Burst of concurrent page loads
- **WHEN** many users load pages within one minute
- **THEN** provider request volume stays within the free tier and users receive cached responses

### Requirement: Deploy from GitHub to free hosting
The production site SHALL be deployed automatically from the GitHub repository's main branch to a free hosting tier over HTTPS, and non-main branches SHALL get preview deployments.

#### Scenario: Merging to main
- **WHEN** a change is merged to the main branch
- **THEN** the production site updates automatically without manual deployment steps

#### Scenario: Opening a feature-branch preview
- **WHEN** a pull request is opened
- **THEN** a preview URL is available for that branch's build
