// Skill keywords for job descriptions and resumes. Shared by the job refresh script and the resume toolkit.
export const KEYWORDS = {
  SQL: /\bsql\b/i,
  Python: /\bpython\b/i,
  'PySpark / Spark': /\bpyspark\b|\bspark\b/i,
  Databricks: /databricks/i,
  Snowflake: /snowflake/i,
  dbt: /\bdbt\b/i,
  Airflow: /airflow/i,
  Kafka: /kafka/i,
  AWS: /\baws\b|amazon web services/i,
  S3: /\bs3\b/i,
  Glue: /\bglue\b/i,
  Redshift: /redshift/i,
  Azure: /\bazure\b/i,
  GCP: /\bgcp\b|google cloud|bigquery/i,
  'Delta Lake': /delta lake/i,
  Iceberg: /iceberg/i,
  Scala: /\bscala\b/i,
  Java: /\bjava\b/i,
  Terraform: /terraform/i,
  Docker: /docker/i,
  Kubernetes: /kubernetes|\bk8s\b/i,
  'CI/CD': /ci\/cd|github actions|jenkins|azure devops/i,
  'Data modelling': /data model(l)?ing|dimensional model|star schema|kimball/i,
  'Data quality': /data quality|great expectations|data validation/i,
  Streaming: /streaming|real[- ]time/i,
  Teradata: /teradata/i,
  Informatica: /informatica/i,
}

export function keywordGap(jobText = '', resumeText = '') {
  const inJob = Object.keys(KEYWORDS).filter((name) => KEYWORDS[name].test(jobText))
  const inResume = new Set(Object.keys(KEYWORDS).filter((name) => KEYWORDS[name].test(resumeText)))
  return { asked: inJob, covered: inJob.filter((name) => inResume.has(name)), missing: inJob.filter((name) => !inResume.has(name)) }
}
