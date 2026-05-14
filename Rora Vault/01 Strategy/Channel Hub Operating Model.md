---
source: editorial
type: strategy
status: active
related:
  - [[Large Room Network]]
  - [[Medium Managed Club]]
  - [[Small One Room World]]
  - [[Channel Hub Overview]]
  - [[Permission Model]]
---

# Channel Hub Operating Model

## Roles

### 1. Verse Owner

The highest local authority inside the Verse.

Controls:
- global rules
- global design limits
- room creation permissions
- support/moderation attachment
- activity overview
- featured rooms
- archived rooms
- global announcements/rules/main channels
- intervention rights
- room approval policies
- visibility defaults
- member permissions within allowed platform bounds

### 2. Room Steward / Room Owner

A delegated operator for a room.

Controls, if allowed by Verse owner:
- room name
- topic
- glyph
- banner
- room-level rules
- channel creation inside room
- channel ordering
- invites/request approval
- room-level moderation
- pinned room info

A room steward is not the owner of a separate server. They operate inside the Verse constitution.

### 3. Channel Moderator

A narrower role for channel-level management.

Controls, if allowed:
- pins
- rules strip
- message moderation
- slow mode
- channel settings
- channel archival request or limited archive

### 4. Member

Normal participant.

Can:
- read/join/post depending on visibility/permissions
- request access
- create rooms if policy allows
- create channels if role allows
- invite users if policy allows

### 5. Visitor / Requester

Not yet a member, or not yet granted access to a specific room.

Can:
- view public surfaces
- request to join
- accept invite
- see limited preview if allowed

### 6. Rora Admin / Platform Support

Platform-level safety/infrastructure layer.

Can:
- intervene for safety/support
- enforce platform policy
- attach support state
- resolve abuse/appeal flows
- maintain infrastructure

## Control Matrix Columns

The roles above map to allowed actions across the following matrix columns:

- create room
- edit room
- archive room
- delete room
- feature room
- create channel
- edit channel
- archive channel
- pin messages
- moderate messages
- configure design
- invite users
- approve requests
- assign room steward
- view activity overview
- escalate support
- override local settings

Default values per role × action vary by mode (see [[Large Room Network]], [[Medium Managed Club]], [[Small One Room World]]).

## Connection Map

### Parent
- [[Channel Hub Overview]]

### Depends On
- [[Permission Model]]
- [[Room Stewardship]]
- [[Visibility Model]]

### Used By
- [[Channel Hub v3A Strategy]]
- [[Large Room Network]]
- [[Medium Managed Club]]
- [[Small One Room World]]
- (every variant)

### Grounded By
- [[route-map]]
- [[database-schema]]
