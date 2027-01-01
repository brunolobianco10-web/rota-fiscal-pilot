# Rota Fiscal · Offline pilot 0.9

**Study planner for Brazilian civil service exams** · Brazilian Portuguese interface · [MIT license](LICENSE)

Rota Fiscal turns weekly availability and subject priorities into a day-by-day study plan. It helps students spot the difference between getting a question right and knowing the answer with confidence. A student who answers 16 of 19 questions correctly but guesses twice sees both scores, 84.2% and 73.7%.

## Run the planner

Download and extract the repository. Open [Rota_Fiscal.html](./Rota_Fiscal.html) in Chrome with JavaScript enabled. The application is a single HTML file with embedded CSS and JavaScript. No server, account, package installation or internet connection is required.

For a fresh demonstration, use a new browser profile. Keep the optional material links empty and use fictional records.

1. Choose **Criar meu plano** to create the default four-week plan. In **Agenda**, inspect the daily allocation of study blocks.
2. Open **Hoje** and choose **Registrar bloco**. Enter a fictional topic, 20 questions attempted, 1 excluded, 16 correct, 2 correct with uncertainty and 45 minutes. Choose **Salvar registro**.
3. In **Desempenho**, check the scores below. The interface uses decimal commas.
4. In **Revisões**, look for follow-ups 1, 7 and 14 days from the scheduled block. A review on or after the exam date is omitted.

| Measure | Calculation | Result |
| --- | --- | --- |
| Valid questions | 20 attempted minus 1 excluded | 19 |
| Acerto (accuracy) | 16 correct out of 19 valid | 84.2% |
| Acerto seguro (confident accuracy) | 14 confident answers out of 19 valid | 73.7% |

## How scheduling works

The planner splits each day's available minutes into blocks capped at 45, 60 or 90 minutes. A weighted rotation assigns subjects to blocks. Each block reserves approximately 10% for a summary, 80% for questions and correction, and 10% for a lesson. Errors, uncertain answers and bookmarked blocks trigger review dates. Subject recommendations consider priority and the gap to the target score once a subject has at least ten valid questions.

## Run the checks

From the extracted directory, run the following command with Node.js. It uses only built-in modules.

```sh
node check.cjs
```

The 13 backup checks cover imported records and review history. The scheduling checks exercise the application's own scheduling and scoring functions. They cover 15 combinations of plan length and block limit, leap dates, score validation, review dates and the exam cutoff. Use the walkthrough above to verify the browser interface separately.

### Backup integrity

The planner checks records when you enter them and when you restore a backup. Every record needs a topic. A completed block needs at least one minute. Total recorded time cannot exceed 1,440 minutes per day, including unfinished blocks. A review must refer to an existing study record. Correcting a score for the same topic preserves the review history even when the block no longer needs a review. The checks cover these rules with synthetic backups.

## Data and scope

The pilot keeps one active cycle in the current browser profile. Generating a replacement cycle can overwrite the current plan. Export a backup before switching cycles. Browser storage can be lost if the file is moved or local data is cleared. Exported JSON contains readable study records and should stay outside source control.

This repository contains the standalone pilot. It excludes the hosted application, accounts, synchronized records, private calendars and paid study materials. Development and test preparation included AI assistance. No AI model runs in the application.

## License

The standalone pilot and its tests are available under the [MIT License](LICENSE). Retain the copyright and permission notices in copies or substantial portions.
