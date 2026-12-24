// LeetCode SQL 50 numbers and slugs were extracted from https://leetcode.com/studyplan/top-sql-50/ (HTTP 200, 2026-11-04).
// Extra LeetCode pages (178, 184, 262, 608, 182) returned HTTP 200. DataLemur slugs were extracted from
// https://datalemur.com/questions; some DataLemur questions need a paid plan, so each day has a free LeetCode fallback.
const lc = (num, slug, title, diff) => ({
  id: `lc-${num}`,
  site: 'LeetCode',
  num,
  title,
  level: { E: 'Easy', M: 'Medium', H: 'Hard' }[diff],
  url: `https://leetcode.com/problems/${slug}/`,
})
const words = (slug) =>
  slug
    .replace(/^sql-/, '')
    .split('-')
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ')
const dl = (slug) => ({
  id: `dl-${slug}`,
  site: 'DataLemur',
  title: words(slug),
  level: 'Interview',
  url: `https://datalemur.com/questions/${slug}`,
  note: 'May need DataLemur premium.',
})

export const sqlProblems = {
  1757: lc(1757, 'recyclable-and-low-fat-products', 'Recyclable and Low Fat Products', 'E'),
  584: lc(584, 'find-customer-referee', 'Find Customer Referee', 'E'),
  595: lc(595, 'big-countries', 'Big Countries', 'E'),
  1148: lc(1148, 'article-views-i', 'Article Views I', 'E'),
  1683: lc(1683, 'invalid-tweets', 'Invalid Tweets', 'E'),
  1378: lc(1378, 'replace-employee-id-with-the-unique-identifier', 'Replace Employee ID With The Unique Identifier', 'E'),
  1068: lc(1068, 'product-sales-analysis-i', 'Product Sales Analysis I', 'E'),
  1581: lc(1581, 'customer-who-visited-but-did-not-make-any-transactions', 'Customer Who Visited but Did Not Make Any Transactions', 'E'),
  197: lc(197, 'rising-temperature', 'Rising Temperature', 'E'),
  1661: lc(1661, 'average-time-of-process-per-machine', 'Average Time of Process per Machine', 'E'),
  577: lc(577, 'employee-bonus', 'Employee Bonus', 'E'),
  1280: lc(1280, 'students-and-examinations', 'Students and Examinations', 'E'),
  570: lc(570, 'managers-with-at-least-5-direct-reports', 'Managers with at Least 5 Direct Reports', 'M'),
  1934: lc(1934, 'confirmation-rate', 'Confirmation Rate', 'M'),
  620: lc(620, 'not-boring-movies', 'Not Boring Movies', 'E'),
  1251: lc(1251, 'average-selling-price', 'Average Selling Price', 'E'),
  1075: lc(1075, 'project-employees-i', 'Project Employees I', 'E'),
  1633: lc(1633, 'percentage-of-users-attended-a-contest', 'Percentage of Users Attended a Contest', 'E'),
  1211: lc(1211, 'queries-quality-and-percentage', 'Queries Quality and Percentage', 'E'),
  1193: lc(1193, 'monthly-transactions-i', 'Monthly Transactions I', 'M'),
  1174: lc(1174, 'immediate-food-delivery-ii', 'Immediate Food Delivery II', 'M'),
  550: lc(550, 'game-play-analysis-iv', 'Game Play Analysis IV', 'M'),
  2356: lc(2356, 'number-of-unique-subjects-taught-by-each-teacher', 'Number of Unique Subjects Taught by Each Teacher', 'E'),
  1141: lc(1141, 'user-activity-for-the-past-30-days-i', 'User Activity for the Past 30 Days I', 'E'),
  1070: lc(1070, 'product-sales-analysis-iii', 'Product Sales Analysis III', 'M'),
  596: lc(596, 'classes-with-at-least-5-students', 'Classes With at Least 5 Students', 'E'),
  1729: lc(1729, 'find-followers-count', 'Find Followers Count', 'E'),
  619: lc(619, 'biggest-single-number', 'Biggest Single Number', 'E'),
  1045: lc(1045, 'customers-who-bought-all-products', 'Customers Who Bought All Products', 'M'),
  1731: lc(1731, 'the-number-of-employees-which-report-to-each-employee', 'The Number of Employees Which Report to Each Employee', 'E'),
  1789: lc(1789, 'primary-department-for-each-employee', 'Primary Department for Each Employee', 'E'),
  610: lc(610, 'triangle-judgement', 'Triangle Judgement', 'E'),
  180: lc(180, 'consecutive-numbers', 'Consecutive Numbers', 'M'),
  1164: lc(1164, 'product-price-at-a-given-date', 'Product Price at a Given Date', 'M'),
  1204: lc(1204, 'last-person-to-fit-in-the-bus', 'Last Person to Fit in the Bus', 'M'),
  1907: lc(1907, 'count-salary-categories', 'Count Salary Categories', 'M'),
  1978: lc(1978, 'employees-whose-manager-left-the-company', 'Employees Whose Manager Left the Company', 'E'),
  626: lc(626, 'exchange-seats', 'Exchange Seats', 'M'),
  1341: lc(1341, 'movie-rating', 'Movie Rating', 'M'),
  1321: lc(1321, 'restaurant-growth', 'Restaurant Growth', 'M'),
  602: lc(602, 'friend-requests-ii-who-has-the-most-friends', 'Friend Requests II: Who Has the Most Friends', 'M'),
  585: lc(585, 'investments-in-2016', 'Investments in 2016', 'M'),
  185: lc(185, 'department-top-three-salaries', 'Department Top Three Salaries', 'H'),
  1667: lc(1667, 'fix-names-in-a-table', 'Fix Names in a Table', 'E'),
  1527: lc(1527, 'patients-with-a-condition', 'Patients With a Condition', 'E'),
  196: lc(196, 'delete-duplicate-emails', 'Delete Duplicate Emails', 'E'),
  176: lc(176, 'second-highest-salary', 'Second Highest Salary', 'M'),
  1484: lc(1484, 'group-sold-products-by-the-date', 'Group Sold Products By The Date', 'E'),
  1327: lc(1327, 'list-the-products-ordered-in-a-period', 'List the Products Ordered in a Period', 'E'),
  1517: lc(1517, 'find-users-with-valid-e-mails', 'Find Users With Valid E-Mails', 'E'),
  178: lc(178, 'rank-scores', 'Rank Scores', 'M'),
  184: lc(184, 'department-highest-salary', 'Department Highest Salary', 'M'),
  262: lc(262, 'trips-and-users', 'Trips and Users', 'H'),
  608: lc(608, 'tree-node', 'Tree Node', 'M'),
  182: lc(182, 'duplicate-emails', 'Duplicate Emails', 'E'),
}

const p = (...items) => items.map((item) => (typeof item === 'number' ? sqlProblems[item] : dl(item)))
const day = (topic, area, read, problems, outcome, interview, industry, tier = 'must', custom = null) => ({
  topic,
  area,
  read,
  problems,
  outcome,
  interview,
  industry,
  tier,
  custom,
})

const raw = [
  day('SELECT, WHERE and NULL logic', 'Basics', 'pg-conditional', p(1757, 584, 595, 1148, 1683), 'Can explain why col <> 2 drops NULL rows.', ['Why does WHERE referee_id <> 2 miss NULL referees?', 'COUNT(*) vs COUNT(col)?'], 'A dashboard silently excludes customers with no referrer because of a <> filter. Find and fix it.'),
  day('INNER and LEFT joins, anti-joins', 'Joins', 'pg-join', p(1378, 1068, 1581), 'Can write an anti-join with LEFT JOIN ... IS NULL and NOT EXISTS.', ['LEFT JOIN with a filter in WHERE vs in ON: what changes?', 'NOT IN vs NOT EXISTS when the subquery has NULLs?'], 'Find orders with no matching shipment in a daily reconciliation.'),
  day('Self joins and date comparison', 'Joins', 'pg-join', p(197, 1661, 577), 'Can join a table to itself on a date offset.', ['How do you compare each row to the previous day without a window function?'], 'Flag sensors whose reading rose versus the previous day.'),
  day('CROSS JOIN and fan-out', 'Joins', 'pg-join', p(1280, 570, 1934), 'Can build a full grid with CROSS JOIN then LEFT JOIN facts.', ['What is join fan-out and how do you detect it?', 'How do you keep zero-count groups in output?'], 'Report every store x day, including days with zero sales.'),
  day('Aggregates and averages', 'Aggregation', 'pg-agg', p(620, 1251, 1075, 1633), 'Can compute weighted averages and handle divide-by-zero.', ['WHERE vs HAVING?', 'Why can AVG of averages be wrong?'], 'Compute average selling price weighted by units, not by rows.'),
  day('Conditional aggregation', 'Aggregation', 'pg-conditional', p(1211, 1193, 1174), 'Can pivot with SUM(CASE WHEN ...) in one pass.', ['How do you compute several metrics in one scan?', 'How do you round percentages safely?'], 'Monthly approved vs total transaction counts per country in one query.'),
  day('First-event logic and retention', 'Aggregation', 'pg-agg', p(550, 'sql-average-post-hiatus-1'), 'Can find each user\u2019s first event and join back.', ['How do you compute day-1 retention?'], 'Share of users who returned the day after first login.'),
  day('GROUP BY patterns', 'Aggregation', 'pg-agg', p(2356, 1141, 1070, 596), 'Can pick the first row per group with a subquery or window.', ['COUNT(DISTINCT) cost at scale?'], 'Daily active users for the last 30 days.'),
  day('HAVING and relational division', 'Aggregation', 'pg-agg', p(1729, 619, 1045), 'Can find customers who bought all products with COUNT(DISTINCT) = total.', ['How do you express "for all" in SQL?'], 'Customers who bought every product in a launch bundle.'),
  day('Advanced joins and CASE', 'Joins', 'pg-conditional', p(1731, 1789, 610, 608), 'Can classify rows with CASE using joins.', ['How do you classify root, inner and leaf nodes in a hierarchy?'], 'Label each employee as root, manager or individual contributor.'),
  day('LAG/LEAD and consecutive rows', 'Window', 'pg-window-tut', p(180, 1204), 'Can use LAG/LEAD and a running SUM to detect runs.', ['Window function vs self-join: which is faster and why?', 'What is the default window frame with ORDER BY?'], 'Detect three consecutive failed loads for the same pipeline.'),
  day('As-of values and buckets', 'Window', 'pg-window', p(1164, 1907), 'Can find the latest value on or before a date.', ['How do you get the price effective on a given date?'], 'Join orders to the product price valid at order time (SCD2 lookup).'),
  day('Subqueries: correlated and scalar', 'CTE', 'pg-cte', p(1978, 626, 1341), 'Can rewrite a correlated subquery as a join or CTE.', ['When is a correlated subquery slow?', 'IN vs EXISTS?'], 'Employees whose manager left; swap seat pairs.'),
  day('Rolling windows and frames', 'Window', 'pg-window', p(1321, 'rolling-average-tweets'), 'Can write ROWS BETWEEN 6 PRECEDING AND CURRENT ROW and explain RANGE vs ROWS.', ['ROWS vs RANGE frames?', 'How do you compute a 7-day moving average with missing days?'], '7-day rolling revenue for a finance dashboard with gaps in dates.'),
  day('UNION ALL and unique-value filters', 'CTE', 'pg-cte', p(602, 585), 'Can stack both sides of a relationship with UNION ALL.', ['UNION vs UNION ALL cost?'], 'Count total friendships when each request stores only one direction.'),
  day('Ranking: ROW_NUMBER, RANK, DENSE_RANK', 'Ranking', 'pg-window', p(178, 185, 'sql-top-three-salaries'), 'Can explain tie behavior of each ranking function.', ['ROW_NUMBER vs RANK vs DENSE_RANK with ties?', 'Top 3 salaries per department?'], 'Top 3 products per category by revenue for a merchandising report.'),
  day('String functions and regex', 'Basics', 'pg-string', p(1667, 1527, 1517), 'Can clean names and validate emails with regex.', ['LIKE vs regex performance?'], 'Standardize customer names and reject invalid emails at load.'),
  day('Deduplication and Nth highest', 'Ranking', 'pg-window', p(182, 196, 176, 'sql-second-highest-salary'), 'Can dedupe keeping the latest row and return NULL when no Nth value exists.', ['Three ways to remove duplicates?', 'How do you keep the latest record per key?'], 'Remove duplicate CDC events keeping the highest sequence per key.'),
  day('STRING_AGG and date ranges', 'Aggregation', 'pg-datetime', p(1484, 1327), 'Can aggregate strings and filter by date ranges.', ['Half-open date ranges: why use >= start AND < end?'], 'Products sold per day as a comma-separated list for an ops email.'),
  day('Interview set: anti-joins and histograms', 'Industry', 'datalemur', p('sql-page-with-no-likes', 'sql-histogram-tweets', 'matching-skills', 1581), 'Can solve classic FAANG-style easy SQL in under 10 minutes each.', ['Explain your query out loud before running it.'], 'Pages with zero likes; tweets-per-user histogram.'),
  day('Interview set: device and parts', 'Industry', 'datalemur', p('laptop-mobile-viewership', 'tesla-unfinished-parts', 'teams-power-users', 1193), 'Can pivot by category with CASE.', ['How do you test a query with edge cases?'], 'Laptop vs mobile viewership split.'),
  day('Interview set: duplicates and trades', 'Industry', 'datalemur', p('duplicate-job-listings', 'completed-trades', 'sql-avg-review-ratings', 196), 'Can count duplicates and group by month.', ['How do you detect duplicate business keys?'], 'Duplicate job listings with the same title and description.'),
  day('Ranking in practice', 'Ranking', 'sf-qualify', p('sql-third-transaction', 'sql-highest-grossing', 184), 'Can filter ranked rows with QUALIFY or a CTE.', ['What does QUALIFY do in Snowflake?'], 'Each user\u2019s third transaction; top 2 products per category.'),
  day('CTEs for readable pipelines', 'CTE', 'pg-cte', p('card-launch-success', 'supercloud-customer', 1045), 'Can break a query into named CTE steps and test each.', ['CTE vs temp table vs subquery?', 'Are CTEs materialized?'], 'Launch-month issuance per card with a CTE per step.'),
  day('Recursive CTEs: hierarchies', 'CTE', 'pg-cte', p(608, 1731), 'Can walk a manager hierarchy with WITH RECURSIVE.', ['How do you stop infinite recursion in a cyclic hierarchy?'], 'Build the full reporting chain for every employee.', 'must', 'Table employees(emp_id, manager_id, name). Write WITH RECURSIVE returning emp_id, top_manager_id, depth. Add a depth < 20 guard and test with a cycle 1->2->1.'),
  day('Funnels and conversion rates', 'Industry', 'datalemur', p('click-through-rate', 'second-day-confirmation', 'signup-confirmation-rate', 1934), 'Can compute funnel conversion with conditional counts.', ['How do you avoid integer division in rates?'], 'Signup-to-activation rate by day.'),
  day('Time-series questions', 'Window', 'pg-window', p('time-spent-snaps', 'odd-even-measurements', 'international-call-percentage'), 'Can number rows per day and pivot by parity.', ['How do you bucket timestamps by hour?'], 'Odd vs even measurements per day for a sensor team.'),
  day('Cohorts, retention and growth', 'Window', 'pg-window', p('user-retention', 'yoy-growth-rate', 'reactivated-users', 550), 'Can compute month-over-month retention and YoY growth with LAG.', ['How do you define an active user?', 'Cohort table design?'], 'Monthly active-user retention for a product review.'),
  day('Hard interview set', 'Industry', 'datalemur', p('repeated-payments', 'median-search-freq', 262), 'Can solve one hard SQL question in under 25 minutes.', ['Walk me through your approach before writing SQL.'], 'Detect payments repeated within 10 minutes at the same merchant.', 'good'),
  day('Streaks: gaps and islands', 'Window', 'pg-window', p('consecutive-filing-years', 'marketing-touch-streak', 'histogram-users-purchases', 180), 'Can use date - ROW_NUMBER() to group consecutive days.', ['Explain gaps-and-islands.'], 'Longest daily login streak per user.'),
  day('Data quality with SQL', 'Industry', 'datalemur', p('fill-missing-product', 'sql-swapped-food-delivery', 'updated-status'), 'Can forward-fill NULLs and repair swapped rows.', ['How would you forward-fill missing values in SQL?'], 'Forward-fill missing category names in a product feed.'),
  day('Optimization: indexes and sargable filters', 'Optimization', 'pg-indexes', p(1141, 1327), 'Can rewrite non-sargable predicates and pick an index.', ['Why can a function on order_date prevent an index range scan?', 'Clustered vs non-clustered?', 'How does partition pruning work in Snowflake or Spark?'], 'A daily report scans 2 years of data because of a function on the date column.', 'must', 'Rewrite DATE(created_at) = \'2026-01-05\' as a half-open range in the reporting time zone. Compare WHERE a = 1 OR b = 1 with disjoint UNION ALL branches: a = 1, then b = 1 AND (a = 1) IS NOT TRUE. Test (1,1), (NULL,1), (1,NULL), (1,1): preserve all four input rows, not six. Check EXCEPT ALL both ways before comparing plans.'),
  day('Execution plans', 'Execution plans', 'pg-explain', p(1070, 185), 'Can read EXPLAIN ANALYZE: scan type, join type, rows estimated vs actual.', ['What does a hash join need in memory?', 'What does a big gap between estimated and actual rows mean?', 'How do you read a Snowflake query profile?'], 'A join that ran in 2 minutes now takes 40 because statistics are stale.', 'must', 'In any Postgres (local or a free hosted one) create orders(10k rows) and customers(1k). Run EXPLAIN ANALYZE before and after CREATE INDEX on orders(customer_id). Write down scan and join types and timing.'),
  day('MERGE, upserts and SCD Type 2', 'Industry', 'sf-merge', p(1164), 'Can write MERGE for SCD1 and the two-step SCD2 pattern.', ['SCD1 vs SCD2 vs SCD3?', 'How do you make an upsert idempotent?'], 'Customer address changes must keep history for compliance.', 'must', 'Tables dim_customer(customer_id, address, valid_from, valid_to, is_current) and stg_customer(customer_id, address, updated_at). Write: (1) UPDATE closing changed current rows, (2) INSERT new versions. Re-run it and prove no duplicates.'),
  day('QUALIFY and deduplication at scale', 'Ranking', 'sf-qualify', p('frequently-purchased-pairs', 182), 'Can dedupe with QUALIFY ROW_NUMBER() = 1.', ['How do you deduplicate a 1 TB table efficiently?'], 'Daily snapshot loads duplicate rows; keep the latest per key.'),
  day('Dimensional modeling', 'Industry', 'kimball', p(1251), 'Can design a star schema and state each table\u2019s grain.', ['Fact vs dimension?', 'What is grain?', 'Star vs snowflake schema?'], 'Design the warehouse for an e-commerce orders dashboard.', 'must', 'Write the grain, keys and columns for fact_order_line, dim_customer (SCD2), dim_product, dim_date. Write the query for revenue by month by customer segment.'),
]

// A LeetCode problem reused on a later day gets its own id (lc-1581.sql-20) so it is solved again, not pre-ticked.
const used = new Set()
export const sqlDays = raw.map((item, index) => {
  const id = `sql-${String(index + 1).padStart(2, '0')}`
  const problems = item.problems.map((problem) => {
    if (!used.has(problem.id)) {
      used.add(problem.id)
      return problem
    }
    return { ...problem, id: `${problem.id}.${id}`, note: 'Repeat: solve again from a blank editor.' }
  })
  return { id, skill: 'sql', minutes: 25, ...item, problems }
})
