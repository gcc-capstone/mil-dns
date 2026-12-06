# COMP 451 — Report Draft 2

**Senior Project 1 — Team Assignment**

For Draft 2, you will revise the sections from Draft 1 and add two new sections documenting your user testing and UI improvements.

Much of the new material should already exist in your previous UI assignments. You may reuse and refine that material rather than writing everything from scratch.

## Report Sections

The final report will contain the following sections:

1. *Cover Page*
2. *Introduction*
3. *Representative Tasks*
4. *Related Work*
5. **Results from User Testing of UI Version 1.0**
6. **Improvements from UI Version 1.0 to Version 2.0**
7. ~~Results from User Testing of UI Version 2.0~~
8. ~~Planned Improvements from UI Version 2.0~~
9. ~~Legal and Ethical Considerations~~
10. *Bibliography*

For this assignment:

- *Italics (Sections 1–4 and 10):* Revise based on instructor feedback and the instructions below.
- **Bold (Sections 5–6):** New sections required for Draft 2.
- ~~Strikethrough (Sections 7–9):~~ Not required for this draft.


## Section 4: Related Work

Revise your Draft 1 text based on instructor feedback and any changes to your design.

**Add at least two additional references to existing software products, bringing your total to at least six.**

For these two new references, focus on **user interface design**. The products do not need to serve the same purpose as your application. They may simply contain UI elements or design ideas that you want to adopt or adapt.

For example:

- Your application needs a control that works well on mobile devices, so you examine another app that uses a slider or similar control.
- You want to improve the layout of a questionnaire, so you examine how Google Forms presents questions and collects responses.
- You need a clearer navigation system, so you study how another application organizes its menus.

For each reference, explain the relevant UI feature, what you like or dislike about its design, and how it influences your own design. **Include screenshots when discussing specific UI elements.**

The following examples illustrate the level of analysis expected.

**Bad example:**

"Hotels.com [1] uses a calendar to pick a range of dates (start and end). We also need to pick a range of dates for our project, so this example will be valuable to us as we design the UI."

**Good example:**

"Hotels.com [1] uses a calendar to pick a range of dates (start and end). Their control (Figure 1) shows both start and end dates on the same calendar, which we will also use in our date range picker. However, their control only provides a subtle indication of whether the next click will select the start date or end date: a blue underline. In our control, we will use a stronger highlight in the title bar and different color circle in the calendar to indicate whether start or end date is next to be selected. Since we do not need to support flexible dates, those parts of the UI can be eliminated to avoid clutter."

*Figure 1: Hotels.com date range selector (insert screenshot).*

## Section 5: Results from User Testing of UI Version 1.0

You may use material from your previous User Testing assignment, revised as needed for the report.

Describe your user testing, including:

- **Testing procedure:** What tasks did you ask users to perform? How did you conduct the testing?
- **Participants:** How many people participated? How did their backgrounds compare with your intended users?
- **Results:** What did you observe? Which tasks caused difficulties? What feedback did users provide?

Discuss the significant findings, particularly problems that influenced your UI improvements.

Include figures or tables where they help communicate the results. You do not need to reproduce all your raw testing notes.

Your discussion should naturally lead into Section 6, where you explain how you responded to the problems discovered.

## Section 6: Improvements from UI Version 1.0 to Version 2.0

Discuss **two significant UI improvements** made between Versions 1.0 and 2.0.

For each improvement:

- Explain what changed.
- Explain what prompted the change (user testing, cognitive walkthroughs, instructor feedback, group discussion, etc.).
- Include before-and-after screenshots illustrating the improvement.

Focus on *why* the new design is better, not simply what looks different.

You do not need to make additional UI changes for this assignment. Document the improvements you have already made.

## Section 10: Bibliography

Revise your bibliography based on instructor feedback. Add citations for the new references discussed in Section 4.

Make sure that all references are properly formatted and cited in the report.

## General Expectations

The general writing expectations from Draft 1 still apply.

- Write clearly, concisely, and professionally.
- The report should be understandable to someone unfamiliar with your project or the assignment.
- Integrate the new sections into the existing report rather than simply pasting in assignment answers without revision.
- Number and caption figures and tables, and refer to them in the text.
- Address the feedback from Draft 1.

**Remember:** These drafts are intended to help you improve the quality of your final report. You should expect to receive corrections and suggestions for further revision.

## Submission

Update `docs/report.md` in your team repository.

Use your normal Git branch and pull-request workflow to incorporate the changes into `main`.

One team member should submit the link to the pull request.

## Grading

The primary considerations for this draft are:

- **Revisions:** Have you adequately addressed feedback from Draft 1?
- **Related Work:** Have you added two meaningful UI-related references and explained their relevance to your design?
- **User Testing:** Is the testing procedure and its findings clearly documented?
- **UI Improvements:** Are two meaningful improvements explained and supported with before-and-after figures?
- **Writing Quality:** Is the report clear, professional, well-organized, and properly formatted?