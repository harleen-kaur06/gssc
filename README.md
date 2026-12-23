
## Public homepage content

The public homepage includes organisation information and activities transcribed from the current GGSSC Canada website, including Multimedia Fast Track Teaching, the free-for-sangat course model and its host-Gurdwara arrangements, and the listed community activities. Contact details are shown as published on the current site. Social profile URLs are intentionally omitted until the official account links are verified.

## Deployment

Pushing to `main` runs `.github/workflows/deploy.yml`. The workflow applies Supabase migrations, deploys the `community-upload` Edge Function, builds the Vite site, and publishes it to GitHub Pages. Required GitHub configuration is documented in the repository Actions settings; credentials must remain in GitHub Secrets and Supabase Function Secrets, never in source files.
