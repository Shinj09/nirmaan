# Database architecture

PostgreSQL on Supabase. Every change is a numbered file in `supabase/migrations`. Changes only add; tables of the live
database are never dropped or renamed.

## The brief's tables, and what is used

| Brief | Use | State |
|---|---|---|
| organizations, organization_members | `businesses`, `memberships` | exists |
| business_profiles | `businesses`, `business_details` | exists |
| business_audit_logs | `business_activity` | **new in 0033** |
| ai_usage | `ai_usage` and the assistant's own limits | exists |
| business_notifications | `push_subscriptions`, reminders | partly |
| industry_registry, module_registry, module_dependencies, organization_modules | small tables, see the module file | Phase 2 |
| industry_configurations | not needed: the industry's list plus `business_modules` says the same | dropped from the plan |
| branches | `branches`, then `branch_id` on records that need it | when a business with two branches needs it |
| business_customers | `customers`: notes and walk-ins; orders, bookings and enquiries are joined by phone number when read | built in `0036` |
| business_suppliers, business_tasks | new tables | Phase 6 |
| business_roles, business_permissions | extra permissions beside owner/admin/staff | after modules |
| business_events, business_automation_rules | a queue of events with retries | Phase 10 |
| subscriptions, business_usage | new tables | Phase 11 |
| business_documents, business_integrations | new tables | when a module needs them |
| retail_products, restaurant_orders, service_appointments | `products`, `orders`, `bookings` are shared by industries | no copies |

## Rules

1. Every table with a business's records has `business_id`, linked to `businesses` with `on delete cascade`.
2. Row level security is on, and visitors have no direct rights on any table.
3. Links between records of one business include `business_id`, so a record cannot point into another business.
4. Changes that need checks or several steps go through a function, which has a fixed `search_path`.
5. Money is `numeric`, never a decimal approximation. Bills and paid orders are cancelled or voided, never deleted.
6. JSON only for settings and website content that code checks first. Business records get real columns.
7. Two people at once: lock the row or let a constraint refuse. Booking times and stock already do this.

`supabase/tests/database/27_boundaries.test.sql` checks rules 1, 2 and the search path for every table and function,
including ones added later.

## Order of the next migrations

| Step | Change | Risk |
|---|---|---|
| 1 | Registry tables, filled by the migration | none, nothing reads them yet |
| 2 | `businesses.industry_id`, filled from today's rules | low, compare old and new answers for every type |
| 3 | `business_modules`, filled so that each business keeps exactly what it has | medium, tested against today's navigation |
| 4 | Public functions check modules | medium, visitors must not lose a working form |
| 5 | `currency`, `time_zone`, `country` on businesses, with Nepal's values | low |

Not urgent: some links to `auth.users` have no index. They matter only when an account is deleted from a large
database. Add them when a measurement shows it.
