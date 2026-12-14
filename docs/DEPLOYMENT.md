# Deploy BriefReady for Round 2

Use the free Render web service defined in [render.yaml](../render.yaml). It serves the Next.js production export and FastAPI from one public HTTPS URL. Demo analysis uses the rule-based mock provider by default. There is no database to provision or API key to enter.

## Publish the demo

1. Push the deployment files to the default branch on GitHub.
2. Open [Deploy to Render](https://render.com/deploy?repo=https%3A%2F%2Fgithub.com%2Fsamm7dx%2FbriefReady-samridh732) and sign in. If prompted, connect the GitHub repository. Give the Blueprint a name, check that it lists one **Free** web service, and deploy.
3. When the service shows **Live**, copy its `https://…onrender.com` URL. Use that URL in the form's **Link to the functioning project** field.

Updates are manual. After pushing a fix, open the service in Render and choose **Manual Deploy → Deploy latest commit**. See [Render's deployment controls](https://render.com/docs/deploys).

## Check it as a judge

1. Open the service URL in an incognito window. In a second tab, open the same URL with `/health` appended and check for `"status":"ok"` and `"provider":"mock"`.
2. Back in the app, paste “Build a website where customers can browse thrifted jackets and reserve one before paying.” Generate a brief. Check that the brief displays findings and follow-up questions, and that you can edit the draft. Use the [end-to-end workflow](../README.md#end-to-end-workflow) to verify the interview flow too.
3. Describe the deployed provider accurately in the Round 2 form. In mock mode, brief generation uses deterministic rules.

Render Free services sleep after 15 minutes without traffic. The first visit after idle can take about a minute. Render's free usage allowances are shared across the workspace. [Render Free plan limits](https://render.com/docs/free)

## Enable Gemini if needed

In the service's **Environment** tab, set `BRIEFREADY_PROVIDER` to `gemini`, set `GEMINI_MODEL` to a model available to your key, and add `GEMINI_API_KEY` as a private server-side variable. Save and deploy, then repeat the incognito check with `"provider":"gemini"`. Google API usage follows your key's quota and billing settings. Anyone who can open the demo can request generation while this mode is enabled.

## Preview with Docker

From the repository root, with a running Docker engine:

```sh
docker build -t briefready .
docker run --rm -p 10000:10000 briefready
```

Open `http://localhost:10000`. The container uses the same production export and API setup as Render.
