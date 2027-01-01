# Rota Fiscal · Offline pilot 0.9

**Study planner for Brazilian civil service exams** · Brazilian Portuguese interface · [MIT license](LICENSE)

Rota Fiscal turns weekly availability and subject priorities into a day-by-day study plan. It helps students spot the difference between getting a question right and knowing the answer with confidence. A student who answers 16 of 19 questions correctly but guesses twice sees both scores, 84.2% and 73.7%.

## Run the planner

Download and extract the repository. Open [Rota_Fiscal.html](./Rota_Fiscal.html) in Chrome with JavaScript enabled. The application is a single HTML file with embedded CSS and JavaScript. No server, account, package installation or internet connection is required.

### Demonstrate with fictional records

For a demonstration, open the local file URL with `?demo=1` at the end, for example `file:///path/to/Rota_Fiscal.html?demo=1`. Use the actual path on your computer. Open that address directly in a fresh profile before sharing your screen. The ordinary page may display an existing plan.

The **Demonstração** button on the ordinary page also opens this temporary mode in a new tab. The demo skips browser storage, disables backup import and export, and omits material links. Reloading the page starts over. Use invented subjects and notes. The planner cannot tell whether the text you enter is private.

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

## Fitting spaced reviews before the exam

**How many pending reviews can a student actually complete within the question time already planned for each subject?** A Friday with 24 minutes for questions cannot absorb two 15-minute reviews. Skipping Saturday makes the order of the remaining reviews matter.

Open **Demonstração → Simular semana apertada** on the cycle setup screen. The example creates eight fictional records across two subjects. Each of the next 15 study days has 30 minutes, including 24 for questions. The **Replanejar** tab previews changes. **Aplicar** keeps them in the current cycle. **Cancelar** discards the preview.

| Minutes per review | Scheduled | No compatible slot | Window closed |
| --- | ---: | ---: | ---: |
| 10 | 22 | 0 | 2 |
| 15 | 15 | 7 | 2 |
| 30 | 0 | 22 | 2 |

With the default 15 minutes, pause today's reviews. The scheduled count drops to 14. Cancel to bring it back to 15. Open **Hoje** and mark the suggested review as complete. Its 15 minutes stay occupied. Reopen it in **Revisões → Todos** to release those minutes. Checking off a review outside its suggested date is a manual completion and consumes no future slot. The base plan and scores are independent of the preview.

### What the scheduler guarantees

- A review needs one uninterrupted slot in its own subject. Duration is fixed for each simulation. Only question time in unlogged blocks from today through the day before the exam is available. Partial records, days off and pauses close slots. Minutes from different blocks cannot be combined. Extra time spent on a different block does not reduce this planned capacity.
- Starting from the original block date, the three windows are days 1–6, days 7–13 and day 14 through the eve of the exam. The exam truncates all windows. A review whose window never opens before the exam is omitted. Every pending review generated appears exactly once, scheduled or waiting with a reason.
- Process slots in chronological order with a deadline heap per subject. Among released reviews, choose the one due to expire first. Break ties by more errors plus uncertain answers, then by ID. If another optimal schedule uses a later-deadline review here, swap the two. The displaced review is already available and remains valid at the later slot. If the earliest review is absent, substitute it without reducing the count. Repeating this argument gives a maximum count for these fixed slots. This does not optimize mastery or adjust subject weights.
- With B blocks, R generated reviews and F paused dates, the scheduler takes O(B + R log(R + 1) + F) time and O(B + R + F) space. The check compares the count against independent bipartite matching in 512 seeded cases. A separate 366-day test checks feasibility and accounting across 5,856 blocks and 8,608 pending reviews. It does not run the matching oracle at that size.

### Experimente em português

Em **Demonstração**, selecione **Simular semana apertada**. Se já criou um ciclo de demonstração, entre em **Novo ciclo** primeiro. Em **Replanejar**, alterne entre 10, 15 e 30 minutos. Compare os totais com a tabela acima. **Pausar nessa data** bloqueia novos encaixes de revisão e mantém os blocos de estudo. Use **Aplicar** ou **Cancelar** antes de sair. Confira o tempo reservado em **Hoje** e **Agenda**. Revise as pendências em **Revisões**.


## Run the checks

From the extracted directory, run the following command with Node.js. It uses only built-in modules.

```sh
node check.cjs
```

The checks cover 13 backup cases, six material link cases and 15 combinations of plan length and block limit, plus leap dates, scoring, reviews and the exam cutoff. A simulated browser profile verifies that a demo skips the saved plan and leaves it untouched. Use the walkthrough above to verify the browser interface separately. Refresh the demo after the last step and confirm that the setup form returns.

### Browser smoke test

Run `node browser-check.cjs` with Node.js 22 and Google Chrome installed. If needed, set `CHROME_BIN` to the browser executable. The check opens a temporary copy in a fresh headless profile, submits a fictional study record through the form, verifies both scores and the three follow-ups, and checks that browser storage stays empty. It requests window widths of 390 and 1280 pixels and checks layout, pauses, undo, preview, cancellation and navigation after applying a change. The profile and copy are discarded. The planner itself needs only the HTML file.

### Backup integrity

The planner checks records when you enter them and when you restore a backup. Every record needs a topic. A completed block needs at least one minute. Total recorded time cannot exceed 1,440 minutes per day, including unfinished blocks. A review must refer to an existing study record. Correcting a score for the same topic preserves the review history even when the block no longer needs a review. Old 0.9 backups default to 15 minutes with no pauses. The planner validates paused dates and time already spent, including subject, window and combined minutes for each target block. The checks cover these rules with synthetic backups.

## Data and scope

In personal mode the pilot keeps one active cycle in the current browser profile. Generating a replacement cycle can overwrite the current plan. Export a backup before switching cycles. Browser storage can be lost if the file is moved or local data is cleared. Exported JSON contains readable study records and should stay outside source control.

Optional material links in personal mode open external websites only when selected. Leave them blank to work offline. Use public HTTPS addresses without account names or passwords in the URL. Avoid private links and access tokens.

If an older plan contains incompatible links, the planner opens a temporary copy with those links removed. **Exportar cópia** downloads the cleaned copy. Automatic saving stays off until you choose **Substituir original…** and confirm the replacement. Importing an older backup also requires confirmation when links need removal. The source file stays unchanged. The planner still rejects invalid study records.

This repository contains the standalone pilot. It excludes the hosted application, accounts, synchronized records, private calendars and paid study materials. Development and test preparation included AI assistance. No AI model runs in the application.

## License

The standalone pilot and its tests are available under the [MIT License](LICENSE). Retain the copyright and permission notices in copies or substantial portions.
