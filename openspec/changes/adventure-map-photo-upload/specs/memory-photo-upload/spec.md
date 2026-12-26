## Purpose

Memory photo upload lets both members of the couple add photos to places and achievements from the adventure map website. Photo files live in private object storage behind the site passphrase, independent of site deployments, and remain recoverable after accidental deletion.

## ADDED Requirements

### Requirement: Upload photos from the website

The system SHALL let an unlocked user attach one or more photos, each with an optional caption of at most 200 characters, to a confirmed or done place or to an unlocked achievement. The system SHALL upload photos one at a time, SHALL show the result of each photo, and SHALL let the user retry a failed photo without selecting it again. Retrying the same photo SHALL NOT create a duplicate.

#### Scenario: Partner uploads photos from a phone

- **WHEN** 小黃 selects three readable photos on a confirmed place and submits them
- **THEN** the three photos appear on that place card with 小黃 recorded as the uploader

#### Scenario: One photo fails

- **WHEN** the second of three uploads fails because the connection drops
- **THEN** the first and third photos are saved, and the second shows its failure reason with a retry action

#### Scenario: Retry after a lost response

- **GIVEN** a photo was stored but its response never reached the phone
- **WHEN** the user retries that photo
- **THEN** exactly one photo record exists for it

#### Scenario: Unreadable format

- **WHEN** the browser cannot decode a selected file
- **THEN** that file is reported as unreadable and the remaining files continue uploading

---
### Requirement: Remove location metadata and resize before storage

The system SHALL re-encode each photo on the device as an upright JPEG whose long edge is at most 1600 pixels plus a thumbnail whose long edge is at most 400 pixels, without enlarging smaller images. The storage service SHALL reject any file that is not a JPEG or that contains EXIF metadata.

#### Scenario: Phone photo with GPS data

- **WHEN** a user uploads a 4000 by 3000 photo containing GPS coordinates
- **THEN** the stored photo is 1600 by 1200, the thumbnail is 400 by 300, and neither contains EXIF metadata

##### Example: Output dimensions

| Input (upright) | Photo | Thumbnail |
| --- | --- | --- |
| 4000x3000 | 1600x1200 | 400x300 |
| 3000x4000 | 1200x1600 | 300x400 |
| 800x600 | 800x600 | 400x300 |
| 300x200 | 300x200 | 300x200 |

#### Scenario: Direct upload containing EXIF

- **WHEN** a client with the correct passphrase sends a JPEG containing EXIF metadata
- **THEN** the storage service responds with status 415 and stores nothing

---
### Requirement: Remember when a photo was taken

The system SHALL read the original capture time from a selected photo before its metadata is removed and SHALL store it with the photo record as local time. The system SHALL NOT store the capture location. When the photo has no valid capture time, the system SHALL store none and SHALL NOT substitute the upload time or file time.

#### Scenario: Phone photo with a capture time

- **WHEN** a user uploads a photo whose metadata records 2026-10-03 14:05:09
- **THEN** the photo record holds 2026-10-03 14:05:09 and the stored files contain no EXIF metadata

#### Scenario: Photo without a capture time

- **WHEN** a user uploads a screenshot without capture metadata
- **THEN** the photo is saved with no capture time

---
### Requirement: Protect photos with the site passphrase

The system SHALL verify the current site passphrase before accepting an upload or issuing a viewing token. Photo files SHALL be readable only with a valid viewing token that expires within 14 days. Storage credentials and the signing key SHALL NOT be present in the website files.

#### Scenario: Wrong passphrase

- **WHEN** a client requests a viewing token or uploads with a wrong passphrase
- **THEN** the storage service responds with status 401 and stores nothing

#### Scenario: Photo address without a valid token

- **WHEN** a client requests a photo with a missing, altered, or expired token
- **THEN** the storage service responds with status 403 without returning image data

#### Scenario: Token expires while the page is open

- **WHEN** a photo request is refused because the token expired
- **THEN** the website obtains a new token once and displays the photo

---
### Requirement: Keep photos independent of site deployments

The system SHALL store uploaded photo files outside the site repository and its published output. Building, deploying, or reverting the website SHALL NOT change or remove uploaded photos.

#### Scenario: Site is redeployed after an upload

- **GIVEN** 小黃 has uploaded a photo
- **WHEN** a new site version is pushed and deployed
- **THEN** the photo remains visible on the same place or achievement

#### Scenario: Photo service is unavailable

- **WHEN** the photo service cannot be reached
- **THEN** the rest of the adventure map works and photo positions show a placeholder

---
### Requirement: Manage photo captions and placement

The system SHALL let an unlocked user edit a photo's caption and move the photo to another existing place or achievement. Captions SHALL be displayed below the photo.

#### Scenario: Move a photo

- **WHEN** a user moves a photo from a place to an achievement
- **THEN** the photo is attached to that achievement and no longer attached to the place

#### Scenario: Target does not exist

- **WHEN** a move names a place or achievement that does not exist
- **THEN** the move is refused and the photo keeps its current placement

---
### Requirement: Keep photos when their place or achievement is deleted

The system SHALL retain photos whose place or achievement is deleted. It SHALL list them in the memory album view as unattached, together with the former place or achievement name, and SHALL let the user attach them elsewhere.

#### Scenario: Delete a place that has photos

- **WHEN** a user deletes a place with two photos
- **THEN** both photos appear in the unattached list with the deleted place's name

---
### Requirement: Recover deleted photos for 30 days

Deleting a photo SHALL move it to a trash view and hide it everywhere else. The system SHALL allow restoration for 30 days after deletion. After 30 days the system SHALL refuse restoration and SHALL permanently remove the photo when a user next opens the site, processing at most 20 photos per opening.

#### Scenario: Restore a photo

- **WHEN** a user restores a photo deleted 10 days ago
- **THEN** the photo returns to its previous placement with its caption

##### Example: Recovery boundary

| Time since deletion | Restore | Permanent removal |
| --- | --- | --- |
| 29 days 23 hours | allowed | refused |
| 30 days | refused | allowed |

#### Scenario: Permanent removal is interrupted

- **GIVEN** removal deleted the files but failed before deleting the record
- **WHEN** a user next opens the site
- **THEN** removal runs again and completes

---
### Requirement: Manage several photos at once

The system SHALL let an unlocked user select several photos and move them to trash or to another placement together, and select several trashed photos and restore them together. When part of a batch fails, the completed photos SHALL keep their new state and the remaining photos SHALL stay selected for another attempt.

#### Scenario: Restore several photos

- **GIVEN** five photos are in the trash
- **WHEN** the user selects three of them and restores them
- **THEN** those three return to their previous placements and two remain in the trash

#### Scenario: Connection drops during a batch

- **WHEN** the second of three selected photos fails to be deleted
- **THEN** the first is in the trash and the other two remain selected

---
### Requirement: Stop uploads before the free storage limit

The system SHALL refuse an upload that would bring the recorded total of photos and thumbnails, including trash, above 9,000,000,000 bytes, and SHALL tell the user that storage is full. Existing photos SHALL remain viewable.

#### Scenario: Storage is full

- **GIVEN** the recorded total is 8,999,900,000 bytes
- **WHEN** a user uploads a photo and thumbnail totaling 280,000 bytes
- **THEN** the upload is refused with a storage-full message and the recorded total is unchanged

---
### Requirement: Show partner uploads automatically

The system SHALL refresh the photo list on other open pages after a photo is added, changed, moved, deleted, or restored, without a manual reload.

#### Scenario: Partner has the site open

- **GIVEN** 阿康 has the achievement section open
- **WHEN** 小黃 uploads a photo to an unlocked achievement
- **THEN** the photo appears on 阿康's page without reloading

---
### Requirement: Upload photos from the computer inbox

The inbox command SHALL resolve each inbox folder to a place or achievement, upload its photos under the same size and metadata rules, and move a folder's originals to the local done folder only after all its photos succeed. Inbox originals SHALL NOT be committed to the repository.

#### Scenario: Process an inbox folder

- **WHEN** 阿康 runs the inbox command with a folder named after a unique place
- **THEN** its photos are attached to that place and the originals move to the done folder

#### Scenario: Partial failure

- **WHEN** one photo in an inbox folder fails to upload
- **THEN** the folder stays in the inbox with the reason, and rerunning the command does not duplicate the photos already uploaded

---
### Requirement: Back up photos to the computer

The backup command SHALL download every recorded photo and thumbnail missing from the backup folder and SHALL save a dated copy of all photo records. It SHALL NOT delete local backup files, and SHALL exit with a failure status when any file could not be downloaded.

#### Scenario: Incremental backup

- **GIVEN** the backup folder already holds 24 of 26 photos
- **WHEN** the backup command runs
- **THEN** only the two missing photos and their thumbnails are downloaded

#### Scenario: Photo later removed from storage

- **WHEN** a backed-up photo is permanently removed from storage and the backup command runs again
- **THEN** the local copy remains

---
### Requirement: Migrate existing photos without losing them

The migration SHALL copy all 24 existing repository photos with their placement and captions before any repository photo is removed. During migration each photo SHALL be displayed exactly once. Rerunning the migration SHALL NOT create duplicates.

#### Scenario: Migration is partly complete

- **GIVEN** 10 of 24 photos have been copied
- **WHEN** a user browses the site
- **THEN** all 24 photos are visible and none appears twice

#### Scenario: Migrated photo is deleted before cleanup

- **GIVEN** a migrated photo has been moved to trash while its repository file still exists
- **WHEN** a user views its former placement
- **THEN** the photo is not displayed there
