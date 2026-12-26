# Spotify user management API

This is the API behind the **User Management** tab in the [Spotify developer dashboard](https://developer.spotify.com/dashboard). It controls who can use an app in development mode. Overplayed uses it to give and remove access.

Spotify doesn't document or support this API, so it can change without notice. Everything here was observed on 2026-12-24 (UTC) against a real development-mode app, unless marked otherwise.

## Before you test it

**Each app can add only 5 users per 24 hours, and removing a user doesn't give the addition back.** Testing against the live app can stop real users from getting access for a day.

## Endpoints

| Action        | Request                                                                                     |
| ------------- | ------------------------------------------------------------------------------------------- |
| List users    | `GET https://developer.spotify.com/api/s4d/warp/clients/{client_id}/users`                  |
| Add a user    | `POST https://developer.spotify.com/api/ws4d/warp/clients/{client_id}/users`                |
| Remove a user | `DELETE https://developer.spotify.com/api/ws4d/warp/clients/{client_id}/users/id/{user_id}` |

Reads use `s4d` and writes use `ws4d`.

All three need an `Authorization: Bearer <token>` header. The token comes from the dashboard's own login, not from the app's client credentials. `.env.example` explains where to find the values we use to get one.

## List users

Returns `200`, with the newest user first:

```json
{
  "users": [
    {
      "id": "<user id>",
      "name": "user@example.com",
      "email": "user@example.com",
      "clientId": "<client id>",
      "createdAt": "2026-12-24T01:30:31.405Z"
    }
  ]
}
```

These are the fields our code reads. There may be others. An app with no users returns `{"users":[]}`.

Additions and removals showed up in the list on the very next request.

## Add a user

```json
{ "name": "user@example.com", "email": "user@example.com" }
```

Returns `200`:

```json
{
  "name": "user@example.com",
  "email": "user@example.com",
  "clientId": "<client id>",
  "createdAt": "2026-12-24T01:30:31.390Z",
  "id": "",
  "needsAnonymization": false
}
```

- **`id` is always empty here.** Get the real one from the list.
- **`createdAt` is not exact.** The list showed a time 10 to 16 ms later for the same user.
- **Emails are not validated.** `not-an-email` and an address with no Spotify account were both accepted, and each took a slot.
- **Emails are case-sensitive.** Adding `USER@EXAMPLE.COM` when `user@example.com` exists creates a second user in a second slot.

### Errors

| Status | Code | When                                               | Message                                                           |
| ------ | ---- | -------------------------------------------------- | ----------------------------------------------------------------- |
| 400    | 3    | `email` is empty, or `name` is missing             | `Invalid request body. Required fields: name, email and clientId` |
| 409    | 6    | The same email, in the same case, is already added | `There already is a user with the provided email for this client` |
| 429    | 8    | 5 users were already added in the last 24 hours    | `You can't add more than 5 users to an App in a 24 hour period.`  |

The 400 message mentions `clientId`, but the one in the URL is enough.

### The daily limit

- Only successful additions count. A 409 and two 400s did not use up the limit.
- Removed users still count.
- The 429 has no `Retry-After` header, so nothing says when the limit clears.
- Once the limit is reached, adding an email that already exists returns 429 instead of 409.

## Remove a user

| Status | Code | When                                   | Body                                                          |
| ------ | ---- | -------------------------------------- | ------------------------------------------------------------- |
| 200    |      | Removed                                | `{}`                                                          |
| 404    | 5    | The user was already removed           | `{"code":5,"message":"Not Found","details":[]}`               |
| 500    | 13   | The id was made up (`doesnotexist123`) | `{"code":13,"message":"Internal Service Error","details":[]}` |

## Error format

Errors have a JSON body, where `code` follows the standard [gRPC status codes](https://grpc.io/docs/guides/status-codes/):

```json
{ "code": 6, "message": "...", "details": [] }
```

The exception is an invalid token, which returns `401` with an empty body and no content type. This applies to both reading and writing.

## What this means for our code

- Lowercase emails before adding them, or one person can take two slots.
- Take the user id from the list, never from the add response.
- Don't compare `createdAt` values for equality.
- Don't validate emails read from the list. One malformed entry would otherwise make the whole list unreadable.
- Treat a 409 when adding and a 404 when removing as signs that an earlier attempt may have worked.
- Don't treat a 429 as a problem with the user being added.

## Not tested yet

- Adding a user when every slot is full. The daily limit was reached first.
- Whether the 24 hours is a rolling window or resets at a fixed time.
- Two additions at the same moment.
- An expired token, as opposed to an invalid one.

If you learn any of these, add them here with the date.

## How this was tested

Requests were sent from a logged-in dashboard page, using the access token that page uses. Our code sends the same `Authorization` header but no dashboard cookies. Test users were removed afterwards.
