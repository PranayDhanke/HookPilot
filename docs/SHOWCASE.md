# HookPilot showcase

Screenshots and recordings belong in [`docs/media/`](media/). Click an image link below to open the full-size image. Replace each suggested filename with the matching image when it is added. Hide API keys, signing secrets, personal data, and private URLs before adding media.

## Working demo

Record event submission, webhook delivery, and the resulting delivery status. Add the recording here:

<video width="640" height="360" controls poster="thumbnail.jpg">
  <source src="./media/demo.mp4" type="video/mp4">
  <source src="video.webm" type="video/webm">
  Your browser does not support the video tag.
</video>

## Tests

Add screenshots that show the test command and its successful summary:

- [API load test results](media/load-test.png)
- [Full API-to-worker delivery test](media/end%20to%20end%20test.png)
- [Redis Streams worker benchmark](media/go%20redis%20test.png)

## Dashboard

Add screenshots of the main product flows:

- [Events overview](media/eventDetail.png)
- [Delivery details and attempt history](media/attemptDetail.png)
- [Destination and event subscriptions](media/destinations.png)

## Grafana metrics

Add screenshots from Grafana after running the API and worker and collecting metrics:

- [Grafana API overview](media/gafana%20req.png)
- [Worker delivery outcomes and latency](media/gafana%20wor.png)

See the [deployment guide](../deployment/README.md) for the Prometheus and Grafana setup.
