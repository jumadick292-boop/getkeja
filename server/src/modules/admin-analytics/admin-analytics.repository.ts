import { pool } from "../../db/pool.js";

export type AnalyticsDateRange = {
  fromDate: string;
  toDate: string;
};

function comparisonWindow({ fromDate, toDate }: AnalyticsDateRange) {
  const start = new Date(`${fromDate}T00:00:00.000Z`);
  const end = new Date(`${toDate}T00:00:00.000Z`);
  const days = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
  const previousEnd = new Date(start.getTime() - 86_400_000);
  const previousStart = new Date(
    previousEnd.getTime() - (days - 1) * 86_400_000,
  );
  return {
    from: fromDate,
    to: toDate,
    previousFrom: previousStart.toISOString().slice(0, 10),
    previousTo: previousEnd.toISOString().slice(0, 10),
  };
}

export async function overview(range: AnalyticsDateRange) {
  const dates = comparisonWindow(range);
  const [
    totals,
    providersByCategory,
    profileComposition,
    propertyCounties,
    listingStatuses,
    applicationStatuses,
    serviceRequestStatuses,
    serviceRequestsByCategory,
    trends,
    activity,
  ] = await Promise.all([
    pool.query(
      `SELECT
           (SELECT COUNT(*)::int FROM users) AS "registeredUsers",
           (SELECT COUNT(*)::int FROM users
             WHERE account_status = 'active' AND is_active = TRUE
               AND is_suspended = FALSE AND is_locked = FALSE AND is_deactivated = FALSE) AS "activeAccounts",
           (SELECT COUNT(*)::int FROM users WHERE registration_type = 'house_seeker') AS "houseSeekers",
           (SELECT COUNT(DISTINCT user_id)::int FROM specialized_profiles
             WHERE profile_category::text NOT IN
               ('house_seeker','tenant','landlord','real_estate_agent','agency','property_manager')) AS "serviceProviders",
           (SELECT COUNT(*)::int FROM properties) AS properties,
           (SELECT COUNT(*)::int FROM units) AS "rentalUnits",
           (SELECT COUNT(*)::int FROM units WHERE status = 'occupied') AS "occupiedRentalUnits",
           (SELECT COUNT(*)::int FROM units WHERE status = 'vacant') AS "vacantRentalUnits",
           (SELECT COUNT(*)::int FROM property_listings) AS listings,
           (SELECT COUNT(*)::int FROM property_enquiries) AS enquiries,
           (SELECT COUNT(*)::int FROM rental_applications) AS "rentalApplications",
           (SELECT COUNT(*)::int FROM rental_applications
             WHERE status IN ('submitted','under_review','pending_documents','pending_payment')) AS "openRentalApplications",
           (SELECT COUNT(*)::int FROM service_requests) AS "serviceRequests",
           (SELECT COUNT(*)::int FROM service_requests WHERE status = 'completed') AS "completedServiceRequests",
           (SELECT COUNT(*)::int FROM specialized_profiles
             WHERE profile_category::text NOT IN
               ('house_seeker','tenant','landlord','real_estate_agent','agency','property_manager')
               AND verification_status IN ('submitted','pending_review')) AS "pendingProviderVerifications",
           (SELECT COUNT(*)::int FROM specialized_profiles
             WHERE profile_category::text NOT IN
               ('house_seeker','tenant','landlord','real_estate_agent','agency','property_manager')
               AND verification_status = 'approved') AS "verifiedProviderProfiles",
           (SELECT COUNT(*)::int FROM users
             WHERE created_at >= $1::date AND created_at < ($2::date + INTERVAL '1 day')) AS "newUsers",
           (SELECT COUNT(*)::int FROM users
             WHERE created_at >= $3::date AND created_at < ($4::date + INTERVAL '1 day')) AS "previousNewUsers",
           (SELECT COUNT(*)::int FROM property_listings
             WHERE created_at >= $1::date AND created_at < ($2::date + INTERVAL '1 day')) AS "newListings",
           (SELECT COUNT(*)::int FROM property_listings
             WHERE created_at >= $3::date AND created_at < ($4::date + INTERVAL '1 day')) AS "previousNewListings",
           (SELECT COUNT(*)::int FROM (
             SELECT user_id, MIN(created_at) AS onboarded_at
               FROM specialized_profiles
              WHERE profile_category::text NOT IN
                ('house_seeker','tenant','landlord','real_estate_agent','agency','property_manager')
              GROUP BY user_id
           ) provider_accounts
            WHERE onboarded_at >= $1::date AND onboarded_at < ($2::date + INTERVAL '1 day')) AS "newProviders",
           (SELECT COUNT(*)::int FROM (
             SELECT user_id, MIN(created_at) AS onboarded_at
               FROM specialized_profiles
              WHERE profile_category::text NOT IN
                ('house_seeker','tenant','landlord','real_estate_agent','agency','property_manager')
              GROUP BY user_id
           ) provider_accounts
            WHERE onboarded_at >= $3::date AND onboarded_at < ($4::date + INTERVAL '1 day')) AS "previousNewProviders",
           (SELECT COUNT(*)::int FROM rental_applications
             WHERE created_at >= $1::date AND created_at < ($2::date + INTERVAL '1 day')) AS "newRentalApplications",
           (SELECT COUNT(*)::int FROM service_requests
             WHERE created_at >= $1::date AND created_at < ($2::date + INTERVAL '1 day')) AS "newServiceRequests"`,
      [dates.from, dates.to, dates.previousFrom, dates.previousTo],
    ),
    pool.query(
      `SELECT profile_category::text AS category,
                COUNT(DISTINCT user_id)::int AS providers,
                COUNT(DISTINCT user_id) FILTER (WHERE verification_status = 'approved')::int AS verified
           FROM specialized_profiles
          WHERE profile_category::text NOT IN
            ('house_seeker','tenant','landlord','real_estate_agent','agency','property_manager')
          GROUP BY profile_category
          ORDER BY providers DESC, category`,
    ),
    pool.query(
      `SELECT profile_category::text AS category,
                COUNT(DISTINCT user_id)::int AS users
           FROM specialized_profiles
          GROUP BY profile_category
          ORDER BY users DESC, category`,
    ),
    pool.query(
      `SELECT COALESCE(NULLIF(BTRIM(county), ''), 'Unspecified') AS county,
                COUNT(*)::int AS properties
           FROM properties
          GROUP BY COALESCE(NULLIF(BTRIM(county), ''), 'Unspecified')
          ORDER BY properties DESC, county
          LIMIT 20`,
    ),
    pool.query(
      `SELECT status::text AS status, COUNT(*)::int AS count
           FROM property_listings
          GROUP BY status
          ORDER BY status`,
    ),
    pool.query(
      `SELECT status::text AS status, COUNT(*)::int AS count
           FROM rental_applications
          GROUP BY status
          ORDER BY status`,
    ),
    pool.query(
      `SELECT status::text AS status, COUNT(*)::int AS count
           FROM service_requests
          GROUP BY status
          ORDER BY status`,
    ),
    pool.query(
      `SELECT sc.domain::text AS domain, sc.id AS category, sc.name,
                COUNT(sr.id)::int AS requests,
                COUNT(sr.id) FILTER (WHERE sr.status = 'completed')::int AS completed
           FROM service_categories sc
           LEFT JOIN service_requests sr ON sr.category_id = sc.id
             AND sr.created_at >= $1::date
             AND sr.created_at < ($2::date + INTERVAL '1 day')
          GROUP BY sc.domain, sc.id, sc.name
          ORDER BY requests DESC, sc.domain, sc.name`,
      [dates.from, dates.to],
    ),
    pool.query(
      `WITH days AS (
           SELECT generate_series($1::date, $2::date, INTERVAL '1 day')::date AS day
         ), registrations AS (
           SELECT created_at::date AS day, COUNT(*)::int AS count FROM users
            WHERE created_at >= $1::date AND created_at < ($2::date + INTERVAL '1 day')
            GROUP BY created_at::date
         ), listings AS (
           SELECT created_at::date AS day, COUNT(*)::int AS count FROM property_listings
            WHERE created_at >= $1::date AND created_at < ($2::date + INTERVAL '1 day')
            GROUP BY created_at::date
         ), provider_accounts AS (
           SELECT user_id, MIN(created_at) AS onboarded_at
             FROM specialized_profiles
            WHERE profile_category::text NOT IN
              ('house_seeker','tenant','landlord','real_estate_agent','agency','property_manager')
            GROUP BY user_id
         ), providers AS (
           SELECT onboarded_at::date AS day, COUNT(*)::int AS count
             FROM provider_accounts
            WHERE onboarded_at >= $1::date AND onboarded_at < ($2::date + INTERVAL '1 day')
            GROUP BY onboarded_at::date
         ), enquiries AS (
           SELECT created_at::date AS day, COUNT(*)::int AS count FROM property_enquiries
            WHERE created_at >= $1::date AND created_at < ($2::date + INTERVAL '1 day')
            GROUP BY created_at::date
         ), applications AS (
           SELECT created_at::date AS day, COUNT(*)::int AS count FROM rental_applications
            WHERE created_at >= $1::date AND created_at < ($2::date + INTERVAL '1 day')
            GROUP BY created_at::date
         ), requests AS (
           SELECT created_at::date AS day, COUNT(*)::int AS count FROM service_requests
            WHERE created_at >= $1::date AND created_at < ($2::date + INTERVAL '1 day')
            GROUP BY created_at::date
         )
         SELECT to_char(days.day, 'YYYY-MM-DD') AS date,
                COALESCE(registrations.count, 0)::int AS registrations,
                COALESCE(listings.count, 0)::int AS listings,
                COALESCE(providers.count, 0)::int AS providers,
                COALESCE(enquiries.count, 0)::int AS enquiries,
                COALESCE(applications.count, 0)::int AS "rentalApplications",
                COALESCE(requests.count, 0)::int AS "serviceRequests"
           FROM days
           LEFT JOIN registrations USING (day)
           LEFT JOIN listings USING (day)
           LEFT JOIN providers USING (day)
           LEFT JOIN enquiries USING (day)
           LEFT JOIN applications USING (day)
           LEFT JOIN requests USING (day)
          ORDER BY days.day`,
      [dates.from, dates.to],
    ),
    pool.query(
      `SELECT source, label, created_at AS "createdAt"
           FROM (
             SELECT 'registration'::text AS source, 'New account registration'::text AS label, created_at
               FROM users
              WHERE created_at >= $1::date AND created_at < ($2::date + INTERVAL '1 day')
             UNION ALL
             SELECT 'listing', 'New rental listing', created_at
               FROM property_listings
              WHERE created_at >= $1::date AND created_at < ($2::date + INTERVAL '1 day')
             UNION ALL
             SELECT 'rental_application', 'New rental application', created_at
               FROM rental_applications
              WHERE created_at >= $1::date AND created_at < ($2::date + INTERVAL '1 day')
             UNION ALL
             SELECT 'service_request', 'New service request', created_at
               FROM service_requests
              WHERE created_at >= $1::date AND created_at < ($2::date + INTERVAL '1 day')
             UNION ALL
             SELECT 'listing_moderation', 'Rental listing ' || new_status::text, created_at
               FROM listing_status_history
              WHERE new_status IN ('published', 'rejected')
                AND created_at >= $1::date AND created_at < ($2::date + INTERVAL '1 day')
             UNION ALL
             SELECT 'provider_verification', 'Provider verification ' || decision, reviewed_at
               FROM profile_verification_records
              WHERE decision IN ('approved', 'rejected')
                AND reviewed_at >= $1::date AND reviewed_at < ($2::date + INTERVAL '1 day')
             UNION ALL
             SELECT 'rental_application', 'Rental application ' || new_status::text, created_at
               FROM rental_application_history
              WHERE created_at >= $1::date AND created_at < ($2::date + INTERVAL '1 day')
             UNION ALL
             SELECT 'service_request', 'Service request ' || new_status::text, created_at
               FROM service_request_history
              WHERE created_at >= $1::date AND created_at < ($2::date + INTERVAL '1 day')
           ) activity
          ORDER BY created_at DESC
          LIMIT 12`,
      [dates.from, dates.to],
    ),
  ]);

  const row = totals.rows[0] ?? {};
  const occupiedRentalUnits = Number(row.occupiedRentalUnits ?? 0);
  const vacantRentalUnits = Number(row.vacantRentalUnits ?? 0);
  const classifiableRentalUnits = occupiedRentalUnits + vacantRentalUnits;
  const growth = (current: number, previous: number) =>
    previous > 0
      ? Math.round(((current - previous) / previous) * 1000) / 10
      : null;

  return {
    period: {
      fromDate: dates.from,
      toDate: dates.to,
      previousFromDate: dates.previousFrom,
      previousToDate: dates.previousTo,
    },
    updatedAt: new Date().toISOString(),
    totals: {
      registeredUsers: row.registeredUsers ?? 0,
      activeAccounts: row.activeAccounts ?? 0,
      houseSeekers: row.houseSeekers ?? 0,
      serviceProviders: row.serviceProviders ?? 0,
      properties: row.properties ?? 0,
      rentalUnits: row.rentalUnits ?? 0,
      occupiedRentalUnits,
      vacantRentalUnits,
      occupancyPercent:
        classifiableRentalUnits > 0
          ? Math.round((occupiedRentalUnits / classifiableRentalUnits) * 1000) /
            10
          : null,
      listings: row.listings ?? 0,
      enquiries: row.enquiries ?? 0,
      rentalApplications: row.rentalApplications ?? 0,
      openRentalApplications: row.openRentalApplications ?? 0,
      serviceRequests: row.serviceRequests ?? 0,
      completedServiceRequests: row.completedServiceRequests ?? 0,
      pendingProviderVerifications: row.pendingProviderVerifications ?? 0,
      verifiedProviderProfiles: row.verifiedProviderProfiles ?? 0,
      newUsers: row.newUsers ?? 0,
      newListings: row.newListings ?? 0,
      newProviders: row.newProviders ?? 0,
      newRentalApplications: row.newRentalApplications ?? 0,
      newServiceRequests: row.newServiceRequests ?? 0,
    },
    growth: {
      usersPercent: growth(
        Number(row.newUsers ?? 0),
        Number(row.previousNewUsers ?? 0),
      ),
      listingsPercent: growth(
        Number(row.newListings ?? 0),
        Number(row.previousNewListings ?? 0),
      ),
      providersPercent: growth(
        Number(row.newProviders ?? 0),
        Number(row.previousNewProviders ?? 0),
      ),
    },
    providersByCategory: providersByCategory.rows,
    profileComposition: profileComposition.rows,
    propertiesByCounty: propertyCounties.rows,
    listingsByStatus: listingStatuses.rows,
    rentalApplicationsByStatus: applicationStatuses.rows,
    serviceRequestsByStatus: serviceRequestStatuses.rows,
    serviceRequestsByCategory: serviceRequestsByCategory.rows,
    trends: trends.rows,
    recentBusinessActivity: activity.rows,
  };
}
