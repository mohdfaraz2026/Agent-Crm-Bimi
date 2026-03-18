Create a **"Template" page under Mail Management** with a **tab-based UI** having two tabs:

1. Program Template
2. Custom Template

---

## 🟦 Tab 1: Program Template

### Flow:

1. Select **Country** (API Based)
2. Based on country, select **University** (filtered via same API logic used in Brochure module)
3. Based on university, select **Program** (only programs of that university)

👉 Important:
This full flow (**Country → University → Program**) must reuse the **existing Brochure module API + logic**. Do NOT create new logic.

---

### Editor:

* Below the selection fields, integrate a **powerful rich text/code editor**
* Prefer:

  * Advanced editor (better than Summernote) OR
  * Monaco Editor / similar (if HTML-based template needed)

### Editor Requirements:

* Rich formatting support (text, links, images)
* HTML support (if possible)
* Clean UI & smooth performance
* Support dynamic placeholders like:

  * {{country}}
  * {{university_name}}
  * {{program_name}}

---

### Save Template:

* Add **Save Template** button
* On save:

  * Store selected Country, University, Program
  * Store editor content
* This will create a reusable **Program-based template**

---

## 🟩 Tab 2: Custom Template

### Flow:

* No dependency on Country/University
* Only input field:

  * **Program Name (manual entry)**

---

### Editor:

* Same powerful editor as Program Template
* User can freely design email content

---

### Save Template:

* Save:

  * Program Name (manual)
  * Editor content

---

## ⚙️ Common Requirements:

* Clean tab switching UI
* Proper validation on all required fields
* Templates should be reusable in Email Scheduler
* Maintain consistent UI/UX across both tabs
* Ensure fast performance and no unnecessary API calls

---

## 🎯 Outcome:

User will be able to:

* Create **Program-specific dynamic templates** (via API data)
* Create **Custom templates** (manual input आधारित)
* Use these templates later in mailing system
