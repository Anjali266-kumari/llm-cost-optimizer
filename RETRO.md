# Retrospective

## 1. The hardest bug I faced

The hardest issue for me was making the AI workload extraction reliable.
The feature takes a plain-English description and sends it to Gemini,
which returns structured workload details for the user to review. It
worked in some tests, but other requests timed out before the review
screen appeared.

At first, it was not clear whether the problem came from the API key,
billing configuration, the request schema, Supabase, the model, or the
network. I used Antigravity to inspect the code and run controlled tests
with synthetic descriptions. One direct Gemini request succeeded, while
a local browser test failed earlier at the rate-limiting step. A later
test reached Gemini but timed out. This showed that similar-looking
failures could occur at different stages.

We checked Supabase's rate-limit RPC and improved timeout handling while
keeping rate limits and budget reservations fail-closed. We also found
that the original timeouts for sequential operations could exceed the
Vercel function's maximum duration. The handler was updated to use a
shared deadline.

The original Gemini model still timed out in a protected Vercel Preview.
We then checked another model's documentation and project quota, tested
Gemini 3.5 Flash Lite locally, and tested it again in Preview. It returned
a workload for review. I learned to separate evidence from assumptions:
a timeout message tells me a request took too long, but it does not
automatically identify which service or network step caused the delay.

## 2. A decision I reversed

One decision I changed was the model used for plain-English workload
extraction. The initial implementation used Gemini 3.8 Flash. It supported
the structured output needed by the application, and an early local
request succeeded. Based on that result, the model seemed suitable for
the intake flow.

Further testing changed that assessment. Some requests completed, but
others took a long time or timed out. One local end-to-end request took
about 47 seconds, and a protected Vercel Preview request returned a 504.
The app showed a manual-entry fallback, but repeatedly waiting that long
would be a poor experience for someone trying the tool.

Rather than simply increasing the timeout, we compared the application
request with a successful diagnostic request and reviewed the model's
configuration. We then investigated Gemini 3.5 Flash Lite as an
alternative. Its documentation described structured-output support, and
Google AI Studio showed a nonzero free-tier quota for my project. A
synthetic local test completed in about 4.7 seconds, and a Preview test
showed the extracted workload review screen.

The trade-off is that a faster, smaller model is not automatically more
accurate or reliable. Users still need to review inferred values, and
one successful request does not prove performance under load. I kept
manual entry as a fallback and treated the free-tier quota and privacy
terms as constraints that must be visible to users.

## 3. How my AI intake prompt evolved

The AI intake has to turn a user's description into structured values
without pretending that vague information is precise. The example used
during testing described a customer-support workload on GPT-4o with
around 40,000 requests per month, 2,000 input tokens, and 500 output
tokens. It also said that the system prompt was repeated on "most
requests" and that "some requests" could be processed overnight.

The challenge was that "most" and "some" do not provide exact percentages.
If the model converted them into numbers without explanation, the cost
engine could produce a confident-looking estimate based on invented
inputs. The intake therefore uses structured output and schema
validation, and the review screen separates extracted, inferred, and
missing information. In the tests I reviewed, the unclear repeated-input
and batch percentages remained blank instead of becoming guessed numbers.

The review step also lets a user inspect values such as provider, task
type, and quality requirement before adding the workload. This matters
because a model can infer a plausible value that is still wrong for the
user's actual requirements. Cost calculation only proceeds after the
workload is reviewed and completed.

I did not keep a reliable record of an early prompt failure or the exact
prompt revision that addressed it, so I cannot provide a verified
before-and-after example. The example above shows the behavior I tested
in the current version: vague percentages remained blank for the user
to complete.

I learned that a clear schema and review process are as important as the
prompt itself. Structured output improves consistency, but it does not
guarantee that the extracted meaning is correct.

## 4. How I used AI coding tools

I used ChatGPT and Antigravity to help plan, implement, test, and
understand the Meterline project. ChatGPT helped me break the assignment
into steps, understand requirements, decide what to test next, and review
results. Antigravity inspected and edited the project, ran commands and
tests, and reported the changes. I used those reports alongside the
website, Vercel, GitHub Actions, Google AI Studio, and Supabase screens
to follow the work.

AI assistance made it possible to move quickly, but I learned that a
generated report should not be treated as proof by itself. For example,
a proposed timeout configuration allowed two Supabase calls of up to
12 seconds each and a Gemini call of up to 45 seconds, while the Vercel
route had a 60-second maximum. The combined worst case could exceed the
route limit. We checked that mismatch, and Antigravity added a shared
deadline so the steps were bounded together.

Another important distinction was between the app's daily budget
reservation and a provider-enforced spending cap. The reservation helps
the app limit its own calls, but it does not independently prove an
unconditional $5-per-day Google billing limit. I used the Google Cloud
and AI Studio screens to check the project's billing state, and the
project was unlinked from its closed billing account.

I would continue to use AI tools for implementation and investigation,
but I would check their assumptions, test user-visible flows, and make
sure documentation reflects what actually happened. The responsibility
for the final submission and its claims remains mine.

## 5. My self-rating

### Discipline: 8/10

I first designed the frontend using Google Stitch, then worked on the input form, cost calculations, AI intake, and report features. I kept track of issues as I tested the app and worked through them step by step.

### Code quality: 7/10

I used TypeScript, validation schemas, and automated tests to make the
application easier to check. Antigravity assisted with writing and
testing the code, so I spent time reviewing its reports and testing
the features myself. I would still like to understand the code more
deeply and improve the areas that rely on assumptions.

### Design sense: 8/10

Starting with Google Stitch helped me visualize the frontend before
building the functionality. I wanted the results to be easy to
understand, so the page shows current spending, potential savings,
model comparisons, and warnings. I also checked the mobile Lighthouse
results and tested the layout on a smaller screen.

### Problem-solving: 9/10

The Gemini timeout was difficult because the same request sometimes
worked and sometimes failed. I used Antigravity to investigate, checked
the Vercel logs, and tested another model before enabling it on the
live site. This taught me to look at the evidence before assuming
where a problem is coming from.

### Product thinking: 7/10

I tried to make the result useful for different users. High-savings
users can request a call, while low-savings users can join a future
price-alert list. When pricing is missing, the app says the result is
partial instead of presenting it as complete.
