## Purpose

Orders the stops of a multi-stop outing into the shortest sensible route and suggests wishlist places that lie on the way.

## ADDED Requirements

### Requirement: Route command

The LINE webhook SHALL treat a text starting with `排順序`, `排順路`, `順路排`, `怎麼走最順`, `最順路線` or `排路線` (optionally after `幫我`) as a route request. Place names after the command SHALL be split on `、`, `,`, `，`, `;`, `/`, `→` and whitespace, up to 10 names. With no names, the stops SHALL be the places on the earliest `confirmed` visit date on or after today.

#### Scenario: Named stops

- **WHEN** a person sends「排順序 士林夜市、故宮、天母」
- **THEN** the three names are looked up in `dating_map_places` and ordered

#### Scenario: Unknown name

- **WHEN** one of the names matches no place
- **THEN** the reply orders the found places and lists the missing name

### Requirement: Shortest order

With 8 stops or fewer the system SHALL choose the order with the shortest total distance among all orders, starting from the person's shared location within 30 minutes or 士林; with more stops it SHALL use nearest neighbour improved by 2-opt. Distance SHALL be straight-line distance × 1.3. The reply SHALL give the total distance and, when shorter, how much less it is than the order given.

#### Scenario: Order improves

- **WHEN** the given order zig-zags between two areas
- **THEN** the reply lists an order that visits each area once and says how many km it saves

### Requirement: On-the-way suggestions

The system SHALL suggest up to 2 wishlist places (status `proposed` or `confirmed`, not already in the route) whose cheapest insertion adds at most min(1.2 km, max(0.4 km, half the route length)), saying after which stop and how much extra distance each adds. The reply SHALL include a Google Maps directions link for the ordered stops.

#### Scenario: Wishlist cafe on the way

- **WHEN** a `proposed` cafe sits 150 m off the leg between stop 1 and stop 2
- **THEN** the reply suggests it after stop 1 with its extra distance
