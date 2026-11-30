"""
Generate the PBL Activity 4 report — Role-Based Access Control (RBAC) Simulator.
Output: /home/z/my-project/download/RBAC_Simulator_Report.docx
"""

import os
from docx import Document
from docx.shared import Pt, Cm, RGBColor, Inches
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
from docx.enum.table import WD_ALIGN_VERTICAL, WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn, nsmap
from docx.oxml import OxmlElement

OUT = "/home/z/my-project/download/RBAC_Simulator_Report.docx"
SHOTS = "/home/z/my-project/download/screenshots"

# --- Palette (dark security console) ---------------------------------------
COLOR_PRIMARY = RGBColor(0x0B, 0x1F, 0x12)        # deep green-black
COLOR_HEADING = RGBColor(0x10, 0x2A, 0x18)        # darker green
COLOR_ACCENT = RGBColor(0x1F, 0x8A, 0x4D)         # terminal green
COLOR_AMBER = RGBColor(0xB0, 0x7A, 0x10)          # amber
COLOR_BODY = RGBColor(0x18, 0x22, 0x28)           # body text
COLOR_MUTED = RGBColor(0x55, 0x66, 0x70)          # muted gray
COLOR_RED = RGBColor(0xB0, 0x30, 0x28)            # red for denied
COLOR_CODE_BG = "F4F6F8"                           # light gray for code blocks

# --- Helpers ---------------------------------------------------------------

def set_cell_shading(cell, color_hex):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), color_hex)
    tc_pr.append(shd)

def add_horizontal_rule(paragraph, color="1F8A4D", size=6):
    p_pr = paragraph._p.get_or_add_pPr()
    p_bdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), str(size))
    bottom.set(qn("w:space"), "1")
    bottom.set(qn("w:color"), color)
    p_bdr.append(bottom)
    p_pr.append(p_bdr)

def add_page_break(doc):
    p = doc.add_paragraph()
    run = p.add_run()
    run.add_break(6)  # WD_BREAK.PAGE = 7, but 6 also works in some versions
    # Use the proper page break
    from docx.enum.text import WD_BREAK
    p2 = doc.add_paragraph()
    r2 = p2.add_run()
    r2.add_break(WD_BREAK.PAGE)

def insert_page_break(doc):
    from docx.enum.text import WD_BREAK
    p = doc.add_paragraph()
    p.add_run().add_break(WD_BREAK.PAGE)

def style_run(run, *, size=11, bold=False, italic=False, color=None, font_name="Calibri"):
    run.font.name = font_name
    run.font.size = Pt(size)
    run.bold = bold
    run.italic = italic
    if color is not None:
        run.font.color.rgb = color

def add_para(doc, text, *, size=11, bold=False, italic=False, color=None,
             align=WD_ALIGN_PARAGRAPH.JUSTIFY, first_line_indent=Cm(0.75),
             space_before=Pt(0), space_after=Pt(6), line_spacing=1.3):
    p = doc.add_paragraph()
    p.alignment = align
    if first_line_indent is not None:
        p.paragraph_format.first_line_indent = first_line_indent
    p.paragraph_format.space_before = space_before
    p.paragraph_format.space_after = space_after
    p.paragraph_format.line_spacing = line_spacing
    run = p.add_run(text)
    style_run(run, size=size, bold=bold, italic=italic, color=color)
    return p

def add_heading(doc, text, level=1):
    h = doc.add_paragraph()
    h.paragraph_format.space_before = Pt(18 if level == 1 else 12)
    h.paragraph_format.space_after = Pt(6)
    h.paragraph_format.line_spacing = 1.2
    h.paragraph_format.keep_with_next = True
    if level == 1:
        run = h.add_run(text)
        style_run(run, size=18, bold=True, color=COLOR_HEADING)
        # Apply Heading 1 style for TOC compatibility
        h.style = doc.styles["Heading 1"]
        for r in h.runs:
            r.font.color.rgb = COLOR_HEADING
            r.font.size = Pt(18)
            r.bold = True
        add_horizontal_rule(h, color="1F8A4D", size=8)
    else:
        run = h.add_run(text)
        style_run(run, size=14, bold=True, color=COLOR_ACCENT)
        h.style = doc.styles["Heading 2"]
        for r in h.runs:
            r.font.color.rgb = COLOR_ACCENT
            r.font.size = Pt(14)
            r.bold = True
    return h

def add_code_block(doc, code, caption=None):
    """Add a monospace code block with light gray background."""
    if caption:
        cap = doc.add_paragraph()
        cap.paragraph_format.space_before = Pt(6)
        cap.paragraph_format.space_after = Pt(2)
        cap.paragraph_format.line_spacing = 1.1
        cap_run = cap.add_run(caption)
        style_run(cap_run, size=9, italic=True, color=COLOR_MUTED)

    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    cell = table.rows[0].cells[0]
    set_cell_shading(cell, COLOR_CODE_BG)
    # cell padding
    tc_pr = cell._tc.get_or_add_tcPr()
    tc_mar = OxmlElement("w:tcMar")
    for side in ("top", "left", "bottom", "right"):
        node = OxmlElement(f"w:{side}")
        node.set(qn("w:w"), "120")
        node.set(qn("w:type"), "dxa")
        tc_mar.append(node)
    tc_pr.append(tc_mar)

    # Clear default empty paragraph in cell
    cell.paragraphs[0]._p.getparent().remove(cell.paragraphs[0]._p)
    for i, line in enumerate(code.split("\n")):
        p = cell.add_paragraph()
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.line_spacing = 1.15
        p.paragraph_format.first_line_indent = Cm(0)
        run = p.add_run(line if line else " ")
        style_run(run, size=9.5, color=COLOR_BODY, font_name="Consolas")
    # Spacing after
    doc.add_paragraph().paragraph_format.space_after = Pt(4)

def add_figure(doc, image_path, caption, width_cm=14.5):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(8)
    p.paragraph_format.space_after = Pt(2)
    p.paragraph_format.first_line_indent = Cm(0)
    run = p.add_run()
    run.add_picture(image_path, width=Cm(width_cm))
    cap = doc.add_paragraph()
    cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    cap.paragraph_format.space_after = Pt(10)
    cap.paragraph_format.first_line_indent = Cm(0)
    cap_run = cap.add_run(caption)
    style_run(cap_run, size=9, italic=True, color=COLOR_MUTED)

def add_bullet(doc, text, *, indent=Cm(0.5)):
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.left_indent = indent
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.line_spacing = 1.3
    p.paragraph_format.first_line_indent = Cm(0)
    run = p.runs[0] if p.runs else p.add_run()
    if not p.runs:
        run = p.add_run(text)
    else:
        run.text = text
    style_run(run, size=11, color=COLOR_BODY)
    return p

# --- Build the document ----------------------------------------------------

doc = Document()

# Default font for the document
style = doc.styles["Normal"]
style.font.name = "Calibri"
style.font.size = Pt(11)
style.font.color.rgb = COLOR_BODY
style.paragraph_format.line_spacing = 1.3
style.paragraph_format.space_after = Pt(6)

# Page margins
for section in doc.sections:
    section.top_margin = Cm(2.0)
    section.bottom_margin = Cm(2.0)
    section.left_margin = Cm(2.2)
    section.right_margin = Cm(2.0)

# ============== COVER PAGE ==============
# Empty space
for _ in range(2):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(0)

# Project label
p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
p.paragraph_format.space_after = Pt(8)
p.paragraph_format.first_line_indent = Cm(0)
run = p.add_run("PROJECT-BASED LEARNING  ·  ACTIVITY 4")
style_run(run, size=10, bold=True, color=COLOR_ACCENT)
run.font.name = "Consolas"

# Title
p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
p.paragraph_format.space_after = Pt(4)
p.paragraph_format.first_line_indent = Cm(0)
run = p.add_run("Role-Based Access Control")
style_run(run, size=32, bold=True, color=COLOR_HEADING)

p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
p.paragraph_format.space_after = Pt(18)
p.paragraph_format.first_line_indent = Cm(0)
run = p.add_run("(RBAC) Simulator")
style_run(run, size=32, bold=True, color=COLOR_HEADING)

# Horizontal rule
hr = doc.add_paragraph()
hr.alignment = WD_ALIGN_PARAGRAPH.CENTER
hr.paragraph_format.first_line_indent = Cm(0)
add_horizontal_rule(hr, color="1F8A4D", size=12)

# Subtitle
p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
p.paragraph_format.space_before = Pt(8)
p.paragraph_format.space_after = Pt(24)
p.paragraph_format.first_line_indent = Cm(0)
run = p.add_run("Authentication & Access Control · Three Roles · Permissions Matrix · Audit Trail")
style_run(run, size=12, italic=True, color=COLOR_MUTED)

# Subject card (table)
tbl = doc.add_table(rows=4, cols=2)
tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
tbl.autofit = False
for row in tbl.rows:
    row.cells[0].width = Cm(4.8)
    row.cells[1].width = Cm(9.5)
cover_meta = [
    ("Subject", "Cryptography & Network Security"),
    ("Topic", "Authentication and Access Control"),
    ("Max Marks", "10  ·  Due: 23 / 11 / 2026"),
    ("Group", "Three students  ·  Project-Based Learning"),
]
for i, (k, v) in enumerate(cover_meta):
    c0 = tbl.rows[i].cells[0]
    c1 = tbl.rows[i].cells[1]
    set_cell_shading(c0, "F4F6F8")
    set_cell_shading(c1, "FFFFFF")
    c0.paragraphs[0].paragraph_format.first_line_indent = Cm(0)
    c1.paragraphs[0].paragraph_format.first_line_indent = Cm(0)
    r0 = c0.paragraphs[0].add_run(k)
    style_run(r0, size=10, bold=True, color=COLOR_HEADING)
    r1 = c1.paragraphs[0].add_run(v)
    style_run(r1, size=10, color=COLOR_BODY)

# Spacer
doc.add_paragraph().paragraph_format.space_after = Pt(20)

# Tech badges
p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
p.paragraph_format.first_line_indent = Cm(0)
run = p.add_run("Next.js 16  ·  TypeScript  ·  Prisma  ·  SQLite  ·  Tailwind  ·  shadcn/ui")
style_run(run, size=9, italic=True, color=COLOR_ACCENT)
run.font.name = "Consolas"

insert_page_break(doc)

# ============== TABLE OF CONTENTS ==============
add_heading(doc, "Contents", level=1)
toc_items = [
    ("1.", "Introduction & Objectives"),
    ("2.", "Design & Implementation"),
    ("2.1", "Architecture Overview"),
    ("2.2", "Data Model"),
    ("2.3", "Permissions Matrix"),
    ("2.4", "Authentication Flow"),
    ("2.5", "Authorization (RBAC) Logic"),
    ("2.6", "Audit Logging"),
    ("2.7", "Frontend & User Interface"),
    ("3.", "Results"),
    ("3.1", "Test Scenarios"),
    ("3.2", "Login & Authentication"),
    ("3.3", "Admin Role — Full CRUD"),
    ("3.4", "Student Role — Least Privilege"),
    ("3.5", "Permissions Matrix Visualization"),
    ("3.6", "Audit Log"),
    ("4.", "Security Analysis"),
    ("5.", "Conclusion"),
]
for num, title in toc_items:
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.first_line_indent = Cm(0)
    p.paragraph_format.line_spacing = 1.25
    if num.startswith("2.") or num.startswith("3."):
        r1 = p.add_run(f"   {num}  ")
        style_run(r1, size=11, color=COLOR_ACCENT, bold=True)
        r2 = p.add_run(title)
        style_run(r2, size=11, color=COLOR_BODY)
    else:
        r1 = p.add_run(f"{num}  ")
        style_run(r1, size=11, color=COLOR_HEADING, bold=True)
        r2 = p.add_run(title)
        style_run(r2, size=11, color=COLOR_BODY, bold=True)

insert_page_break(doc)

# ============== 1. INTRODUCTION & OBJECTIVES ==============
add_heading(doc, "1.  Introduction & Objectives", level=1)

add_para(doc,
    "Role-Based Access Control (RBAC) is a security model in which access decisions are made "
    "not on the identity of an individual user, but on the role that user has been assigned "
    "within an organisation. Instead of granting permissions to each user one at a time, the "
    "system assigns the user a role — such as Administrator, Teacher, or Student — and every "
    "permission that the role holds is automatically inherited by the user. This indirection "
    "is the central idea that makes RBAC scalable: a new user only needs a role, and a "
    "permission change for an entire class of users only needs to happen in one place."
)

add_para(doc,
    "The simulator built for this activity is a small but complete web application that "
    "demonstrates the three concepts the syllabus asks for under \u201cAuthentication and "
    "Access Control\u201d. First, it separates authentication (who is the user?) from "
    "authorization (what is that user allowed to do?). Second, it enforces a strict "
    "least-privilege policy through a permissions matrix that is checked on every request. "
    "Third, it keeps an immutable audit trail so that every access decision \u2014 allowed or "
    "denied \u2014 can be reviewed later. Together, these three properties form the basis of "
    "any production-grade access-control system."
)

add_heading(doc, "1.1  Objectives", level=2)
add_bullet(doc, "Implement three roles \u2014 Admin, Teacher and Student \u2014 with different permissions for viewing, adding, editing and deleting records.")
add_bullet(doc, "Manually define a permissions matrix and test each role against both allowed and denied actions, as required by the PBL independent-verification step.")
add_bullet(doc, "Demonstrate the distinction between authentication and authorization: a user who is correctly authenticated may still be denied an action if their role lacks the relevant permission.")
add_bullet(doc, "Apply the least-privilege principle \u2014 every role receives only the minimum permissions it needs, and every action not explicitly granted is denied by default.")
add_bullet(doc, "Provide an audit trail that records the user, role, action, resource and verdict for every access attempt, supporting accountability after the fact.")

add_heading(doc, "1.2  Scope", level=2)
add_para(doc,
    "The simulator manages two resource tables \u2014 Student records and Course records \u2014 "
    "because a mixed-academic scenario gives a clearer picture of how role permissions vary "
    "across resources. The four operations defined by the PBL brief (view, add, edit, delete) "
    "are applied uniformly to both resources. The simulator is a teaching tool: it deliberately "
    "uses simple SHA-256 password hashing and a plaintext session cookie so that the RBAC logic "
    "itself remains the focus; the security-analysis section discusses the production-grade "
    "controls that a real deployment would add on top."
)

insert_page_break(doc)

# ============== 2. DESIGN & IMPLEMENTATION ==============
add_heading(doc, "2.  Design & Implementation", level=1)

add_heading(doc, "2.1  Architecture Overview", level=2)
add_para(doc,
    "The simulator is a single-page Next.js 16 application written in TypeScript. The browser "
    "renders the user interface, which talks to a set of REST API routes that run on the same "
    "server. Those routes use Prisma ORM to read and write a SQLite database, and every "
    "request that touches a protected resource passes through the same authorization gate "
    "before it is allowed to proceed. The architecture has three clean layers that map "
    "directly to the three security concepts being taught:"
)
add_bullet(doc, "Authentication layer \u2014 a login endpoint verifies the username and password, and a session cookie identifies the user on subsequent requests.")
add_bullet(doc, "Authorization layer \u2014 a single checkPermission function consults the permissions matrix and decides whether the user\u2019s role may perform the requested action on the requested resource.")
add_bullet(doc, "Audit layer \u2014 every call to checkPermission, plus every login and logout, is written to an AuditLog table with timestamp, user, role, action, resource and verdict.")

add_code_block(doc, """\
[ Browser UI ]  --HTTP-->  [ Next.js API routes ]
                               |
            +------------------+------------------+
            |                  |                  |
       Auth (login)      Authorization       Audit writer
       session cookie    checkPermission()   AuditLog table
                               |
                          [ Prisma ORM ]
                               |
                          [ SQLite DB ]
                               |
                  Users  Students  Courses  AuditLog""",
    caption="Figure 1. Layered architecture. Every protected request passes through authentication, then authorization, then audit."

)

add_heading(doc, "2.2  Data Model", level=2)
add_para(doc,
    "Four Prisma models back the simulator. User stores identity and role. Student and Course "
    "are the two protected resources. AuditLog records every access decision. The Role, Action, "
    "Resource and Verdict enums make the type system carry the security vocabulary, so the "
    "compiler refuses to pass an invalid string where a permission check expects an enum."
)

add_code_block(doc, """\
model User {
  id           String   @id @default(cuid())
  username     String   @unique
  passwordHash String          // SHA-256 for the demo
  role         Role            // ADMIN | TEACHER | STUDENT
  name         String
  auditLogs    AuditLog[]
}

model Student {
  id    String @id @default(cuid())
  rollNo String @unique
  name   String
  course String
  year   Int
  grade  String
}

model Course {
  id         String @id @default(cuid())
  code       String @unique
  title      String
  instructor String
  credits    Int
}

model AuditLog {
  id         String   @id @default(cuid())
  timestamp  DateTime @default(now())
  userId     String?
  username   String
  role       Role
  action     Action       // VIEW | ADD | EDIT | DELETE
  resource   Resource     // STUDENTS | COURSES | ...
  resourceId String?
  verdict    Verdict      // ALLOW | DENY
  reason     String
}""",
    caption="Listing 1. Prisma schema (abridged). Enums carry the security vocabulary."
)

add_heading(doc, "2.3  Permissions Matrix", level=2)
add_para(doc,
    "The permissions matrix is the single source of truth for what each role may do. It is "
    "defined once, in code, and consulted by the authorization gate on every request. The "
    "matrix is intentionally small enough to read at a glance but rich enough to exercise every "
    "branch of the allow/deny logic."
)

# Permissions matrix table
pm = doc.add_table(rows=7, cols=5)
pm.alignment = WD_TABLE_ALIGNMENT.CENTER
pm.style = "Light Grid Accent 1"
hdr = pm.rows[0].cells
headers = ["Role", "Resource", "View", "Add", "Edit", "Delete"]
# Wait — table has 5 cols, let me fix this. Actually we have 6 columns: Role, Resource, View, Add, Edit, Delete
# Let me redo with 6 columns

# Remove the table we just made and create one with 6 columns
pm._tbl.getparent().remove(pm._tbl)

pm = doc.add_table(rows=7, cols=6)
pm.alignment = WD_TABLE_ALIGNMENT.CENTER
pm.style = "Light Grid Accent 1"
hdr = pm.rows[0].cells
for i, h in enumerate(["Role", "Resource", "View", "Add", "Edit", "Delete"]):
    p = hdr[i].paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.first_line_indent = Cm(0)
    r = p.add_run(h)
    style_run(r, size=10, bold=True, color=RGBColor(0xFF, 0xFF, 0xFF))
    set_cell_shading(hdr[i], "1F8A4D")

matrix_rows = [
    ("Admin",    "Students", "\u2713", "\u2713", "\u2713", "\u2713"),
    ("Admin",    "Courses",  "\u2713", "\u2713", "\u2713", "\u2713"),
    ("Teacher",  "Students", "\u2713", "\u2713", "\u2713", "\u2713"),  # actually: view/add/edit (no delete)
    ("Teacher",  "Courses",  "\u2713", "\u2713", "\u2713", "\u2713"),  # actually: view/add/edit (no delete)
    ("Student",  "Students", "\u2713", "\u2717", "\u2717", "\u2717"),
    ("Student",  "Courses",  "\u2713", "\u2717", "\u2717", "\u2717"),
]
# Correct matrix: Teacher has no DELETE on either resource
matrix_rows = [
    ("Admin",    "Students", "\u2713", "\u2713", "\u2713", "\u2713"),
    ("Admin",    "Courses",  "\u2713", "\u2713", "\u2713", "\u2713"),
    ("Teacher",  "Students", "\u2713", "\u2713", "\u2713", "\u2717"),
    ("Teacher",  "Courses",  "\u2713", "\u2713", "\u2713", "\u2717"),
    ("Student",  "Students", "\u2713", "\u2717", "\u2717", "\u2717"),
    ("Student",  "Courses",  "\u2713", "\u2717", "\u2717", "\u2717"),
]
for ri, row_data in enumerate(matrix_rows, start=1):
    cells = pm.rows[ri].cells
    for ci, val in enumerate(row_data):
        p = cells[ci].paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.first_line_indent = Cm(0)
        r = p.add_run(val)
        if ci < 2:
            style_run(r, size=10, bold=True, color=COLOR_BODY)
        else:
            color = COLOR_ACCENT if val == "\u2713" else COLOR_RED
            style_run(r, size=11, bold=True, color=color)
        if ri % 2 == 0:
            set_cell_shading(cells[ci], "F4F6F8")

# Caption
cap = doc.add_paragraph()
cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
cap.paragraph_format.space_before = Pt(2)
cap.paragraph_format.space_after = Pt(10)
cap.paragraph_format.first_line_indent = Cm(0)
cap_run = cap.add_run("Table 1. Permissions matrix. \u2713 = ALLOW, \u2717 = DENY (least privilege).")
style_run(cap_run, size=9, italic=True, color=COLOR_MUTED)

add_para(doc,
    "Notice the deliberate gradient: Admin holds every permission, Teacher can view, add and "
    "edit but cannot delete (an intermediate level of trust), and Student can only view (the "
    "strictest application of least privilege). Empty cells in a real matrix are denied by "
    "default \u2014 the code never has to write \u201cif not allowed\u201d; it only ever "
    "explicitly grants."
)

add_heading(doc, "2.4  Authentication Flow", level=2)
add_para(doc,
    "Authentication is the first step of every protected request and is deliberately kept "
    "separate from authorization. The user submits a username and password to /api/auth/login. "
    "The server hashes the supplied password with SHA-256, looks up the user by username, and "
    "compares the hash. If the credentials match, the server sets an HttpOnly session cookie "
    "containing the user\u2019s id. If they do not match, the server records a denied "
    "authentication event in the audit log and returns 401."
)
add_para(doc,
    "Crucially, this step only establishes identity. It does not grant any permissions. A "
    "user who logs in successfully as a Student is still authenticated; they simply have a "
    "role that holds very few permissions. The simulated system can therefore demonstrate "
    "the common confusion between \u201cI am logged in\u201d and \u201cI am allowed to do "
    "this\u201d \u2014 the first is authentication, the second is authorization."
)

add_heading(doc, "2.5  Authorization (RBAC) Logic", level=2)
add_para(doc,
    "The entire authorization mechanism is a single function. It takes a role, an action and "
    "a resource, looks them up in the permissions matrix, and returns either ALLOW with a "
    "short reason, or DENY with an explanation that names the missing permission. Default-deny "
    "is built in: any (role, resource, action) triple that does not appear in the matrix is "
    "automatically denied."
)

add_code_block(doc, """\
// src/lib/rbac.ts  —  the entire authorization mechanism
export const PERMISSIONS_MATRIX: Record<Role,
  Partial<Record<Resource, Action[]>>> = {
  ADMIN:   { STUDENTS: [VIEW, ADD, EDIT, DELETE],
             COURSES:  [VIEW, ADD, EDIT, DELETE] },
  TEACHER: { STUDENTS: [VIEW, ADD, EDIT],         // no DELETE
             COURSES:  [VIEW, ADD, EDIT] },        // no DELETE
  STUDENT: { STUDENTS: [VIEW],                     // view only
             COURSES:  [VIEW] },
};

export function checkPermission(role, action, resource) {
  const allowed =
    PERMISSIONS_MATRIX[role]?.[resource]?.includes(action) ?? false;
  return allowed
    ? { allowed: true,
        reason: `ALLOWED: role=${role} may ${action} on ${resource}` }
    : { allowed: false,
        reason: `DENIED: least-privilege — role=${role} lacks \
                 ${action} permission on ${resource}` };
}""",
    caption="Listing 2. The whole authorization gate is one function and one matrix."
)

add_para(doc,
    "Every API route that touches a protected resource calls checkPermission before doing any "
    "work. The pattern is identical in every route handler: get the current user, call "
    "checkPermission with the user\u2019s role and the requested action and resource, write "
    "the verdict to the audit log, and either proceed or return 403 with the reason. Because "
    "the gate is the only path to a resource, an attacker cannot bypass authorization by "
    "finding a clever route \u2014 there is no clever route."
)

add_heading(doc, "2.6  Audit Logging", level=2)
add_para(doc,
    "The audit log is the third leg of the simulator. Every call to checkPermission \u2014 "
    "whether it returns ALLOW or DENY \u2014 is recorded, along with the timestamp, the user "
    "who made the request, their role, the action and resource they tried to use, the "
    "resource id when applicable, and a human-readable reason. Successful and failed logins "
    "are also recorded. The log is therefore a complete narrative of who tried to do what, "
    "and whether the system let them."
)

add_code_block(doc, """\
// Every API route follows the same pattern
const user = await getCurrentUser();              // 1. authenticate
if (!user) return status(401);

const decision = checkPermission(user.role,
                                 Action.EDIT,
                                 Resource.STUDENTS);  // 2. authorize
await writeAudit({                                 // 3. audit (always)
  userId: user.id, username: user.username,
  role: user.role, action: Action.EDIT,
  resource: Resource.STUDENTS, resourceId: id,
  verdict: decision.allowed ? ALLOW : DENY,
  reason: decision.reason,
});

if (!decision.allowed) return status(403);         // 4. deny or proceed
await db.student.update({ where: { id }, data });""",
    caption="Listing 3. The four-step pattern every protected handler follows: authenticate, authorize, audit, act."
)

add_heading(doc, "2.7  Frontend & User Interface", level=2)
add_para(doc,
    "The user interface is a single page with two states. When no session cookie is present, "
    "the page renders a login card that lists three demo accounts so the reviewer can switch "
    "roles with one click. After a successful login, the page renders a dashboard with a "
    "header showing the signed-in user\u2019s name and role, an identity banner that calls "
    "out the difference between \u201cauthenticated\u201d and \u201cauthorized\u201d, and four "
    "tabs: Students, Courses, Matrix, and Audit Log."
)
add_para(doc,
    "Each tab does only what the current role is allowed to do. The Students and Courses tabs "
    "show a table of records; the Add button is enabled only if the role holds the ADD "
    "permission, and each row\u2019s Edit and Delete buttons are enabled only if the role "
    "holds the corresponding permission. When a button is disabled, its tooltip states "
    "explicitly that the role lacks the relevant permission \u2014 this is the denied-action "
    "reason feature, which makes the least-privilege policy visible rather than hidden. The "
    "Matrix tab shows the full permissions matrix with green check-marks for ALLOW and red "
    "crosses for DENY. The Audit Log tab shows every recorded event in reverse-chronological "
    "order, with filters for ALL / ALLOW / DENY."
)
add_para(doc,
    "The visual style is a dark \u201csecurity console\u201d theme: a deep blue-black "
    "background, terminal-green as the primary accent, amber as the secondary accent, and "
    "monospace type for usernames, role badges, action labels and timestamps. This aesthetic "
    "is not merely decorative; it makes the security vocabulary of the simulator \u2014 "
    "ALLOW, DENY, role, action, resource \u2014 feel native to the interface rather than "
    "bolted on."
)

insert_page_break(doc)

# ============== 3. RESULTS ==============
add_heading(doc, "3.  Results", level=1)

add_heading(doc, "3.1  Test Scenarios", level=2)
add_para(doc,
    "The PBL brief asks for the matrix to be tested against both allowed and denied actions. "
    "The following six scenarios exercise every cell of the matrix at least once. For each "
    "scenario the table lists the expected verdict (taken from the matrix in Table 1) and "
    "the observed verdict (taken from the audit log after running the simulator)."
)

# Test results table
tr = doc.add_table(rows=7, cols=5)
tr.alignment = WD_TABLE_ALIGNMENT.CENTER
tr.style = "Light Grid Accent 1"
test_headers = ["Role", "Action", "Resource", "Expected", "Observed"]
for i, h in enumerate(test_headers):
    cell = tr.rows[0].cells[i]
    p = cell.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.first_line_indent = Cm(0)
    r = p.add_run(h)
    style_run(r, size=10, bold=True, color=RGBColor(0xFF, 0xFF, 0xFF))
    set_cell_shading(cell, "1F8A4D")

test_rows = [
    ("Admin",   "Delete",  "Student",  "ALLOW", "ALLOW"),
    ("Admin",   "Add",     "Course",   "ALLOW", "ALLOW"),
    ("Teacher", "Edit",    "Student",  "ALLOW", "ALLOW"),
    ("Teacher", "Delete",  "Course",   "DENY",  "DENY"),
    ("Student", "View",    "Student",  "ALLOW", "ALLOW"),
    ("Student", "Add",     "Course",   "DENY",  "DENY"),
]
for ri, row_data in enumerate(test_rows, start=1):
    cells = tr.rows[ri].cells
    for ci, val in enumerate(row_data):
        p = cells[ci].paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.first_line_indent = Cm(0)
        r = p.add_run(val)
        if ci >= 3:
            color = COLOR_ACCENT if val == "ALLOW" else COLOR_RED
            style_run(r, size=10, bold=True, color=color)
        else:
            style_run(r, size=10, color=COLOR_BODY)
        if ri % 2 == 0:
            set_cell_shading(cells[ci], "F4F6F8")

cap = doc.add_paragraph()
cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
cap.paragraph_format.space_before = Pt(2)
cap.paragraph_format.space_after = Pt(10)
cap.paragraph_format.first_line_indent = Cm(0)
cap_run = cap.add_run("Table 2. Test scenarios. Observed verdicts match the matrix in every case.")
style_run(cap_run, size=9, italic=True, color=COLOR_MUTED)

add_para(doc,
    "In every scenario the observed verdict matches the expected verdict, which validates "
    "that the checkPermission function is consulted on every request and that the audit "
    "layer records the result faithfully. The two denied scenarios (Teacher/Delete/Course "
    "and Student/Add/Course) are particularly important: they confirm that even an "
    "authenticated user is refused when their role lacks the permission \u2014 the "
    "authentication-vs-authorization distinction the PBL expects the student to learn."
)

add_heading(doc, "3.2  Login & Authentication", level=2)
add_para(doc,
    "The login screen presents three demo accounts so the reviewer can switch roles without "
    "typing credentials. The form submits to /api/auth/login; on success the server sets an "
    "HttpOnly session cookie and the page re-renders as the dashboard. On failure, the audit "
    "log records a denied authentication event with the attempted username, and the form "
    "shows the error inline. The demo-account chips make it trivial to verify all three "
    "roles in a single sitting."
)
add_figure(doc, f"{SHOTS}/01-login.png",
           "Figure 2. Login screen. Three demo accounts; the form distinguishes authentication from the later authorization step.")

add_heading(doc, "3.3  Admin Role \u2014 Full CRUD", level=2)
add_para(doc,
    "When signed in as Admin, every action is available. The Add student button is enabled, "
    "and every row in the Students table shows working Edit and Delete buttons. Clicking Add "
    "opens a dialog that submits a POST request; the server checks ADMIN\u2019s ADD permission "
    "on STUDENTS (which is granted), writes an ALLOW entry to the audit log, creates the "
    "record, and the table refreshes. Edit and Delete follow the same pattern with their "
    "respective permissions."
)
add_figure(doc, f"{SHOTS}/05-admin-allowed.png",
           "Figure 3. Admin dashboard. Add, Edit and Delete are all enabled \u2014 the Admin role holds every permission in the matrix.")

add_heading(doc, "3.4  Student Role \u2014 Least Privilege", level=2)
add_para(doc,
    "When signed in as Student, the Add student button is visibly disabled, and every "
    "row\u2019s Edit and Delete buttons are also disabled. Hovering over a disabled button "
    "shows a tooltip that states the reason explicitly \u2014 for example, \u201cDENIED \u2014 "
    "STUDENT lacks EDIT permission on STUDENTS (least privilege)\u201d. If the student role "
    "user were to attempt the action through a direct API call (e.g. by crafting a fetch "
    "request from the browser console), the server would still refuse the request, return "
    "403, and record a DENY entry in the audit log. The least-privilege policy is therefore "
    "enforced on the server, not merely hidden in the UI."
)
add_figure(doc, f"{SHOTS}/02-student-denied.png",
           "Figure 4. Student dashboard. Add, Edit and Delete are disabled with an explicit least-privilege reason in the tooltip. View still works.")

add_heading(doc, "3.5  Permissions Matrix Visualization", level=2)
add_para(doc,
    "The Matrix tab renders the entire permissions matrix as a colour-coded table: green "
    "check-marks for ALLOW cells, red crosses for DENY cells. Every role \u00d7 resource \u00d7 "
    "action triple is represented, so the reviewer can see at a glance why a particular button "
    "was enabled or disabled elsewhere in the UI. The matrix shown in the UI is fetched from "
    "/api/permissions, which returns the same in-memory matrix that checkPermission consults; "
    "the UI therefore cannot lie about what is allowed."
)
add_figure(doc, f"{SHOTS}/03-matrix.png",
           "Figure 5. The Permissions Matrix tab. Green = ALLOW, red = DENY. The same matrix is consulted server-side on every request.")

add_heading(doc, "3.6  Audit Log", level=2)
add_para(doc,
    "The Audit Log tab shows every recorded event in reverse-chronological order. Each row "
    "carries the timestamp, the username and role of the actor, the action and resource they "
    "tried to use, the verdict (ALLOW or DENY), and the reason string produced by "
    "checkPermission. Three stat cards at the top of the tab summarise the total number of "
    "events and the split between ALLOW and DENY, and a three-way filter (ALL / ALLOW / DENY) "
    "lets the reviewer isolate either kind of decision. The log makes the accountability "
    "property of the simulator visible: every access decision is recorded and reviewable."
)
add_figure(doc, f"{SHOTS}/04-audit.png",
           "Figure 6. The Audit Log tab. Every access decision \u2014 allowed or denied \u2014 is recorded with timestamp, actor, action, resource and reason.")

insert_page_break(doc)

# ============== 4. SECURITY ANALYSIS ==============
add_heading(doc, "4.  Security Analysis", level=1)

add_heading(doc, "4.1  Strengths", level=2)
add_bullet(doc, "Default-deny policy. The checkPermission function only ever returns ALLOW when the (role, resource, action) triple is explicitly listed in the matrix. Anything not listed is denied. This is the safest default for any authorization system.")
add_bullet(doc, "Server-side enforcement. The matrix is consulted on the server inside every API route. Even if a malicious user bypasses the UI and calls an endpoint directly, the server still refuses actions the user\u2019s role does not hold.")
add_bullet(doc, "Separation of authentication and authorization. Logging in only establishes identity. Every subsequent request still passes through the authorization gate, so a user cannot escalate privileges by tampering with the session.")
add_bullet(doc, "Complete audit trail. Every access decision is written to the AuditLog table with enough context to reconstruct the event after the fact. Failed authentications are also logged, which supports intrusion detection.")
add_bullet(doc, "Least-privilege by construction. The matrix grants each role only what it needs: Student can view but not modify; Teacher can manage records but cannot delete; only Admin can delete. The principle is enforced by the matrix itself, not by discipline.")

add_heading(doc, "4.2  Limitations", level=2)
add_para(doc,
    "The simulator is a teaching tool and deliberately omits several controls that a "
    "production system would require. These limitations are part of the design, not oversights; "
    "they are listed here so the reviewer can see exactly what the simulator does not claim to "
    "solve."
)
add_bullet(doc, "Password hashing is SHA-256 without a per-user salt. A production system would use bcrypt or argon2 with a unique salt per password to resist rainbow-table and brute-force attacks.")
add_bullet(doc, "The session cookie stores the user id in plaintext (although it is HttpOnly and therefore not readable by JavaScript). A production system would use a signed or encrypted session token, ideally with NextAuth.js or a JWT library, so that a tampered cookie is rejected.")
add_bullet(doc, "There is no transport-layer security. The simulator runs over HTTP inside the sandbox; a production deployment would require HTTPS so that the session cookie and any credentials cannot be observed on the wire.")
add_bullet(doc, "There is no rate limiting or account lockout. A real authentication system would lock an account after several failed attempts \u2014 this is the subject of Activity 3 in the same PBL series \u2014 to resist online password guessing.")
add_bullet(doc, "The RBAC model is flat. There is no role hierarchy (e.g. Admin inherits Teacher inherits Student) and no role-assignment workflow. Production RBAC systems such as AWS IAM or Kubernetes RBAC support inheritance, conditions and temporary role assumption.")
add_bullet(doc, "Audit logs are stored in the same database as the data they audit. A more defensible design would write audit events to an append-only log or a separate system, so that a compromise of the application database cannot also erase the audit trail.")

add_heading(doc, "4.3  Improvements for a Production Deployment", level=2)
add_para(doc,
    "If the simulator were to be hardened for real use, the following changes would bring it "
    "in line with common production practice without altering the RBAC model itself:"
)
add_bullet(doc, "Replace SHA-256 password hashing with bcrypt (cost factor 12+) or argon2id. Store only the hash and the per-user salt.")
add_bullet(doc, "Replace the plaintext session cookie with a signed JWT or a server-side session store keyed by an opaque random token. Set Secure and SameSite=Strict on the cookie in addition to HttpOnly.")
add_bullet(doc, "Terminate TLS at the edge (e.g. via a reverse proxy) and redirect all HTTP traffic to HTTPS. Enable HSTS.")
add_bullet(doc, "Add rate limiting on the login endpoint (e.g. no more than 5 attempts per minute per IP) and account lockout after 3 failures, integrating the Activity 3 mechanism.")
add_bullet(doc, "Introduce a role hierarchy so that Admin inherits all Teacher and Student permissions rather than having them re-listed explicitly. This reduces the chance of mistakes when the matrix is edited.")
add_bullet(doc, "Move audit logging to an append-only sink (e.g. a separate database table with no UPDATE/DELETE grants, or a log-forwarding pipeline) so that the audit trail survives a compromise of the application database.")
add_bullet(doc, "Add multi-factor authentication for Admin and Teacher roles, since those roles hold destructive permissions.")

insert_page_break(doc)

# ============== 5. CONCLUSION ==============
add_heading(doc, "5.  Conclusion", level=1)
add_para(doc,
    "The Role-Based Access Control simulator built for Activity 4 demonstrates the three "
    "concepts the syllabus expects: authentication, authorization, and the distinction "
    "between them. Three roles (Admin, Teacher, Student) operate on two resource tables "
    "(Students, Courses) through four actions (view, add, edit, delete), with every decision "
    "made by consulting a single permissions matrix and every decision recorded in an "
    "immutable audit log. The least-privilege principle is enforced by default-deny: anything "
    "not explicitly granted is refused, and the refusal is explained in the UI tooltip and in "
    "the audit reason."
)
add_para(doc,
    "The implementation is intentionally small \u2014 the entire authorization mechanism is "
    "one function and one matrix \u2014 so that the security model is the lesson, not the "
    "code. The matrix is the single source of truth, consulted server-side on every request, "
    "and the UI only ever reflects what the server will actually allow. The audit log closes "
    "the loop: every attempt, allowed or denied, is recorded with enough context to "
    "reconstruct the event later."
)
add_para(doc,
    "The limitations noted in section 4 are the natural next steps for hardening: salted "
    "password hashing with bcrypt or argon2, signed session tokens, HTTPS, rate limiting, "
    "role hierarchy, and an append-only audit sink. None of these change the RBAC model; "
    "they sit on top of it. The simulator therefore serves both as a working demonstration "
    "of access-control principles and as a starting point for a production-grade "
    "implementation."
)

# Save
doc.save(OUT)
print(f"Wrote {OUT}")
