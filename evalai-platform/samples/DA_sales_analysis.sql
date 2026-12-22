-- Monthly revenue, ranking and growth by region
CREATE INDEX idx_orders_date_region ON orders (order_date, region_id);

WITH monthly AS (
    SELECT r.region_name,
           DATE_TRUNC('month', o.order_date) AS month,
           SUM(o.amount) AS revenue
    FROM orders o
    JOIN regions r ON r.region_id = o.region_id
    WHERE o.status = 'completed'
    GROUP BY r.region_name, DATE_TRUNC('month', o.order_date)
),
ranked AS (
    SELECT region_name, month, revenue,
           RANK() OVER (PARTITION BY month ORDER BY revenue DESC) AS region_rank,
           LAG(revenue) OVER (PARTITION BY region_name ORDER BY month) AS prev_revenue
    FROM monthly
)
SELECT region_name, month, revenue, region_rank,
       ROUND(100.0 * (revenue - prev_revenue) / NULLIF(prev_revenue, 0), 1) AS mom_growth_pct
FROM ranked
ORDER BY month, region_rank;
