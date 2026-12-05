# GetKeja Localization Terminology (EN / SW)

Task 16.4 reference for consistent English (Kenyan) and Swahili (Kiswahili) terms
across property discovery, listings and inventory. Use these translations for
recurring concepts so future tasks stay consistent. Do not translate stored
classification keys or database enum values sent in API payloads.

| Concept | English | Swahili |
| --- | --- | --- |
| Property | Property | Jengo |
| Unit | Unit | Kipengele |
| Student room | Student room | Chumba cha mwanafunzi |
| Student bed | Student bed | Kitanda cha mwanafunzi |
| Listing scope | Listing scope | Wigo wa tangazo |
| Entire property | Entire property | Jengo lote |
| Individual unit | Individual unit | Kipengele kimoja |
| Listing | Listing | Tangazo |
| New listing | New listing | Tangazo jipya |
| Edit listing | Edit listing | Hariri tangazo |
| Publish | Publish | Chapisha |
| Draft | Draft | Rasimu |
| Pause | Pause | Simamisha |
| Resume | Resume | Endeleza |
| Withdraw | Withdraw | Acha |
| Archive | Archive | Hifadhi |
| Rent | Rent | Kodi |
| Sale | Sale | Uuzaji |
| Deposit | Deposit | Dhamana |
| Negotiable | Negotiable | Inajadilika |
| Furnished | Furnished | Imeequipwa |
| Amenities | Amenities | Huduma |
| Classification | Classification | Aina |
| Category | Category | Aina |
| Inventory | Inventory | Orodha |
| Pricing basis | Pricing basis | Msingi wa bei |
| Frequency | Frequency | Mara |
| Monthly | Monthly | Kila mwezi |
| Per bed | Per bed | Kwa kitanda |
| Per room | Per room | Kwa chumba |
| Available | Available | Inapatikana |
| Occupied | Occupied | Imechukuliwa |
| Vacant | Vacant | Wazi |

Notes:
- Prices use `KES` and the device number/currency formatters (`AppFormatters`).
- Dates use the account `dateFormat`/`numberFormat` preferences.
- Enum values (e.g. `available`, `per_bed`, `residential`) are never translated
  in API payloads; only display labels are localized.

## Task 16.5 additions (provider workflows)

| Concept | English | Swahili |
| --- | --- | --- |
| Media / primary image | Media / Primary image | Picha / Picha kuu |
| Assigned agent | Assigned agent | Mwakala aliyepangwa |
| Assigned caretaker | Assigned caretaker | Mtunza aliyepangwa |
| Site visit | Site visit | Klabu ya kutembelea |
| Appointment | Appointment | Miadi |
| Check-in / check-out | Check-in / check-out | Kuingia / kutoka |
| Availability period | Availability period | Kipindi cha upatikanaji |
| Listing intent | Listing intent | Lengo la tangazo |
| Market category | Market category | Aina ya soko |
| Intended audience | Intended audience | Hadhira iliyokusudiwa |
| Audience: general | General | Wote |
| Audience: students | Students | Wanafunzi |
| Audience: professionals | Professionals | Wataalamu |
| Audience: families | Families | Familia |
| Audience: tourists | Tourists | Watalii |
| Intended for | Intended for | Inakusudiwa kwa |
| Listing status: draft | Draft | Rasimu |
| Listing status: pending review | Pending review | Inasubiri ukaguzi |
| Listing status: published | Published | Imechapishwa |
| Listing status: rejected | Rejected | Imekataliwa |
| Listing status: paused | Paused | Imesimamishwa |
| Listing status: withdrawn | Withdrawn | Imeondolewa |
| Listing status: archived | Archived | Imehifadhiwa |
| Submit for review | Submit for review | Wasilisha kwa ukaguzi |
| Unpublish | Unpublish | Ondoa chapisho |
| Moderation | Moderation | Ukaguzi |
| Construction status | Construction status | Hali ya ujenzi |
| Gender accommodation policy | Gender accommodation policy | Sera ya jins |
| Quiet hours | Quiet hours | Saa za utulivu |
| Service charge | Service charge | Ada ya huduma |
| Security deposit | Security deposit | Dhamana ya usalama |
| Land details | Land details | Maelezo ya ardhi |
| Land area | Land area | Eneo la ardhi |
| Area unit | Area unit | Kipimo cha eneo |
| Tenure | Tenure | Umiliki |
| Land use | Land use | Matumizi ya ardhi |
| Plot reference | Plot reference | Namba ya kiwanja |
| Zoning | Zoning | Ukanda |
| Access road | Access road | Barabara ya kuingia |
| Utilities | Utilities | Huduma |
| Topography | Topography | Topografia |
| Water available | Water available | Maji yanapatikana |
| Area units: acres/hectares/sqm/sqft | Acres / Hectares / Square metres / Square feet | Ekari / Hektari / Mitara ya mraba / Futia za mraba |
| Moderator | Moderator | Msimamizi |
| Moderation dashboard | Moderation dashboard | Dashibodi ya usimamizi |
| Review queue | Review queue | Foleni ya ukaguzi |
| Pending review | Pending review | Inasubiri ukaguzi |
| Approve listing | Approve listing | Idhinisha tangazo |
| Reject listing | Reject listing | Kataa tangazo |
| Rejection reason | Rejection reason | Sababu ya kukataa |
| Moderation history | Moderation history | Historia ya ukaguzi |
| Publication status | Publication status | Hali ya kuchapishwa |

Backend error codes map to localized messages via
`core/errors/localized_error.dart` (`localizedErrorMessage`); unknown codes keep
the server-provided detail. Publication failures use stable codes
(`CLASSIFICATION_INCOMPLETE`, `CLASSIFICATION_INVALID`, `LOCATION_INCOMPLETE`,
`PRICE_MISSING`, `INVENTORY_UNAVAILABLE`, `LAND_DETAILS_INCOMPLETE`) surfaced in
the response `details` array.