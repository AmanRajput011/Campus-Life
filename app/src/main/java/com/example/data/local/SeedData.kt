package com.example.data.local

import java.time.LocalDate
import java.time.format.DateTimeFormatter

object SeedData {
    suspend fun ensureSeeded(dao: CampusDao) {
        if (dao.countUsers() > 0) return

        val now = System.currentTimeMillis()
        val dayMs = 86_400_000L

        // 1. University & Colleges
        val aktuId = dao.insertUniversity(
            UniversityEntity(
                name = "Dr. A.P.J. Abdul Kalam Technical University",
                shortName = "AKTU",
                code = "AKTU",
                city = "Lucknow",
                state = "Uttar Pradesh",
            ),
        )

        val collegeId = dao.insertCollege(
            CollegeEntity(
                universityId = aktuId,
                name = "Institute of Engineering & Technology",
                shortName = "IET Lucknow",
                code = "IET052",
                city = "Lucknow",
            ),
        )
        dao.insertCollege(
            CollegeEntity(
                universityId = aktuId,
                name = "Ajay Kumar Garg Engineering College",
                shortName = "AKGEC",
                code = "AKG027",
                city = "Ghaziabad",
            ),
        )
        dao.insertCollege(
            CollegeEntity(
                universityId = aktuId,
                name = "JSS Academy of Technical Education",
                shortName = "JSSATE Noida",
                code = "JSS091",
                city = "Noida",
            ),
        )

        // 2. Courses
        val btechId = dao.insertCourse(
            CourseEntity(
                universityId = aktuId,
                name = "Bachelor of Technology",
                shortName = "B.Tech",
                code = "BTECH",
                durationYears = 4,
                totalSemesters = 8,
                hasBranches = true,
            ),
        )
        val bcaId = dao.insertCourse(
            CourseEntity(
                universityId = aktuId,
                name = "Bachelor of Computer Applications",
                shortName = "BCA",
                code = "BCA",
                durationYears = 3,
                totalSemesters = 6,
                hasBranches = false,
            ),
        )

        // 3. Branches for B.Tech
        val cseId = dao.insertBranch(
            BranchEntity(courseId = btechId, name = "Computer Science & Engineering", shortName = "CSE", code = "CSE"),
        )
        dao.insertBranch(
            BranchEntity(courseId = btechId, name = "Information Technology", shortName = "IT", code = "IT"),
        )
        dao.insertBranch(
            BranchEntity(courseId = btechId, name = "Electronics & Communication", shortName = "ECE", code = "ECE"),
        )
        dao.insertBranch(
            BranchEntity(courseId = btechId, name = "CSE (AI & Machine Learning)", shortName = "AI-ML", code = "AIML"),
        )

        // 4. Academic Years & Semesters for B.Tech (Years 1-4, Sem 1-8)
        val btechYears = (1..4).map { yr ->
            yr to dao.insertAcademicYear(
                AcademicYearEntity(
                    courseId = btechId,
                    yearNumber = yr,
                    label = when (yr) {
                        1 -> "1st Year"
                        2 -> "2nd Year"
                        3 -> "3rd Year"
                        else -> "4th Year"
                    },
                ),
            )
        }.toMap()

        val btechSems = mutableMapOf<Int, Long>()
        for (sem in 1..8) {
            val yr = (sem + 1) / 2
            btechSems[sem] = dao.insertSemester(
                SemesterEntity(
                    courseId = btechId,
                    academicYearId = btechYears[yr]!!,
                    semesterNumber = sem,
                    label = "Semester $sem",
                ),
            )
        }

        // Academic Years & Semesters for BCA (Years 1-3, Sem 1-6)
        for (yr in 1..3) {
            val yId = dao.insertAcademicYear(
                AcademicYearEntity(courseId = bcaId, yearNumber = yr, label = "${yr}${if (yr == 1) "st" else if (yr == 2) "nd" else "rd"} Year"),
            )
            dao.insertSemester(SemesterEntity(courseId = bcaId, academicYearId = yId, semesterNumber = yr * 2 - 1, label = "Semester ${yr * 2 - 1}"))
            dao.insertSemester(SemesterEntity(courseId = bcaId, academicYearId = yId, semesterNumber = yr * 2, label = "Semester ${yr * 2}"))
        }

        val sem3Id = btechSems[3]!!
        val sem4Id = btechSems[4]!!
        val year2Id = btechYears[2]!!

        // 5. Examination Types (strictly PUT & EXTERNAL)
        val putId = dao.insertExaminationType(
            ExaminationTypeEntity(
                universityId = aktuId,
                name = "PUT (Pre-University Test)",
                code = "PUT",
                description = "Pre-University Test covering the full semester syllabus.",
                sortOrder = 1,
            ),
        )
        val externalId = dao.insertExaminationType(
            ExaminationTypeEntity(
                universityId = aktuId,
                name = "External Semester Examination (AKTU)",
                code = "EXTERNAL",
                description = "Final AKTU external university theory semester examination.",
                sortOrder = 2,
            ),
        )

        // 6. Subjects for B.Tech CSE Semester 3
        val dsId = dao.insertSubject(
            SubjectEntity(
                universityId = aktuId,
                courseId = btechId,
                branchId = cseId,
                semesterId = sem3Id,
                name = "Data Structure",
                code = "BCS301",
                credits = 4,
                description = "Linear and non-linear data structures, sorting, searching, trees, and graphs.",
            ),
        )
        val coaId = dao.insertSubject(
            SubjectEntity(
                universityId = aktuId,
                courseId = btechId,
                branchId = cseId,
                semesterId = sem3Id,
                name = "Computer Organization & Architecture",
                code = "BCS302",
                credits = 4,
                description = "Processor design, ALU, control unit, memory hierarchy, and I/O organization.",
            ),
        )
        val dstlId = dao.insertSubject(
            SubjectEntity(
                universityId = aktuId,
                courseId = btechId,
                branchId = cseId,
                semesterId = sem3Id,
                name = "Discrete Structures & Theory of Logic",
                code = "BCS303",
                credits = 3,
                description = "Set theory, relations, posets, lattices, propositional logic, and graph theory.",
            ),
        )
        val tcId = dao.insertSubject(
            SubjectEntity(
                universityId = aktuId,
                courseId = btechId,
                branchId = cseId,
                semesterId = sem3Id,
                name = "Technical Communication",
                code = "BAS301",
                credits = 3,
                description = "Professional writing, presentations, interviews, and technical documentation.",
            ),
        )
        // One Semester 4 subject to test alternate semester browsing
        val osId = dao.insertSubject(
            SubjectEntity(
                universityId = aktuId,
                courseId = btechId,
                branchId = cseId,
                semesterId = sem4Id,
                name = "Operating Systems",
                code = "BCS401",
                credits = 4,
                description = "Processes, CPU scheduling, deadlocks, memory management, and file systems.",
            ),
        )

        // Units & Topics for Data Structure
        val dsU1 = dao.insertUnit(UnitEntity(subjectId = dsId, unitNumber = 1, title = "Introduction & Linked Lists"))
        dao.insertTopic(TopicEntity(unitId = dsU1, title = "Time and space complexity, Asymptotic notations (O, Ω, Θ)", orderIndex = 1))
        dao.insertTopic(TopicEntity(unitId = dsU1, title = "Singly, Doubly & Circular Linked Lists", orderIndex = 2))
        dao.insertTopic(TopicEntity(unitId = dsU1, title = "Sparse Matrix Representation using Arrays & Lists", orderIndex = 3))

        val dsU2 = dao.insertUnit(UnitEntity(subjectId = dsId, unitNumber = 2, title = "Stacks & Queues"))
        dao.insertTopic(TopicEntity(unitId = dsU2, title = "Infix to Postfix conversion and evaluation", orderIndex = 1))
        dao.insertTopic(TopicEntity(unitId = dsU2, title = "Recursion and Tower of Hanoi", orderIndex = 2))
        dao.insertTopic(TopicEntity(unitId = dsU2, title = "Circular Queue, Deque & Priority Queue", orderIndex = 3))

        val dsU3 = dao.insertUnit(UnitEntity(subjectId = dsId, unitNumber = 3, title = "Searching & Sorting"))
        dao.insertTopic(TopicEntity(unitId = dsU3, title = "Linear Search, Binary Search & Hashing", orderIndex = 1))
        dao.insertTopic(TopicEntity(unitId = dsU3, title = "Merge Sort, Quick Sort & Heap Sort", orderIndex = 2))

        val dsU4 = dao.insertUnit(UnitEntity(subjectId = dsId, unitNumber = 4, title = "Trees & Graphs"))
        dao.insertTopic(TopicEntity(unitId = dsU4, title = "BST, AVL Trees & B-Trees", orderIndex = 1))
        dao.insertTopic(TopicEntity(unitId = dsU4, title = "BFS, DFS, Prim's, Kruskal's & Dijkstra's Algorithm", orderIndex = 2))

        val coaU1 = dao.insertUnit(UnitEntity(subjectId = coaId, unitNumber = 1, title = "Bus Architecture & Data Representation"))
        dao.insertTopic(TopicEntity(unitId = coaU1, title = "Bus arbitration methods (Daisy chaining, Polling)", orderIndex = 1))
        dao.insertTopic(TopicEntity(unitId = coaU1, title = "Booth's multiplication algorithm", orderIndex = 2))

        val coaU2 = dao.insertUnit(UnitEntity(subjectId = coaId, unitNumber = 2, title = "Memory Hierarchy & Pipelining"))
        dao.insertTopic(TopicEntity(unitId = coaU2, title = "Cache mapping techniques (Direct, Associative, Set-Associative)", orderIndex = 1))
        dao.insertTopic(TopicEntity(unitId = coaU2, title = "Instruction pipelining and hazard handling", orderIndex = 2))

        val dstlU1 = dao.insertUnit(UnitEntity(subjectId = dstlId, unitNumber = 1, title = "Sets, Relations & Posets"))
        dao.insertTopic(TopicEntity(unitId = dstlU1, title = "Equivalence relations and Hasse diagrams", orderIndex = 1))
        dao.insertTopic(TopicEntity(unitId = dstlU1, title = "Propositional logic & Rules of inference", orderIndex = 2))

        // 7. Users (Student + Main Admin)
        val studentSalt = PasswordHasher.generateSalt()
        val studentId = dao.insertUser(
            UserProfileEntity(
                email = "student@campuslife.edu",
                username = "aarav.sharma",
                passwordHash = PasswordHasher.hash("student123", studentSalt),
                passwordSalt = studentSalt,
                fullName = "Aarav Sharma",
                gender = "male",
                role = "student",
                emailVerified = true,
                onboardingCompleted = true,
                universityId = aktuId,
                collegeId = collegeId,
                courseId = btechId,
                branchId = cseId,
                academicYearId = year2Id,
                semesterId = sem3Id,
                academicSession = "2025-26",
            ),
        )

        val adminSalt = PasswordHasher.generateSalt()
        dao.insertUser(
            UserProfileEntity(
                email = "admin@campuslife.edu",
                username = "campus.admin",
                passwordHash = PasswordHasher.hash("admin123", adminSalt),
                passwordSalt = adminSalt,
                fullName = "Dr. Priya Verma",
                gender = "female",
                role = "super_admin",
                emailVerified = true,
                onboardingCompleted = true,
                universityId = aktuId,
                collegeId = collegeId,
                courseId = btechId,
                branchId = cseId,
                academicYearId = year2Id,
                semesterId = sem3Id,
                academicSession = "2025-26",
            ),
        )

        // 8. Study Materials & Syllabus
        val mat1 = dao.insertMaterial(
            StudyMaterialEntity(
                title = "Unit 1: Asymptotic Notations & Linked Lists Notes",
                description = "Complete handwritten-style unit summary with complexity proofs and C code examples.",
                materialType = "unit_notes",
                universityId = aktuId,
                courseId = btechId,
                branchId = cseId,
                academicYearId = year2Id,
                semesterId = sem3Id,
                subjectId = dsId,
                unitNumber = 1,
                examTypeCode = "PUT",
                subjectName = "Data Structure",
                subjectCode = "BCS301",
                semesterLabel = "Semester 3",
                yearLabel = "2nd Year",
                fileName = "BCS301_Unit1_Notes.pdf",
                fileSizeLabel = "2.4 MB",
                downloadCount = 142,
                contentBody = """
UNIT 1: INTRODUCTION & LINKED LISTS (BCS301)

1. Time & Space Complexity
• Big-O (O): Upper bound on worst-case growth rate. Example: Binary Search is O(log n).
• Big-Omega (Ω): Lower bound on best-case growth rate.
• Big-Theta (Θ): Tight bound when upper and lower bounds match asymptotically.

2. Singly vs Doubly vs Circular Linked Lists
• Singly Linked List: Each node holds [data | next]. O(1) insert at head, O(n) search.
• Doubly Linked List: Each node holds [prev | data | next]. Supports bidirectional traversal and O(1) deletion when node pointer is given.
• Circular Linked List: Last node points back to head, ideal for round-robin CPU scheduling.

3. Sparse Matrix Representation
When more than 2/3 of matrix entries are zero, store only non-zero entries as (row, col, value) triplets or linked nodes to save memory.

4. Quick Exam Tip (7 Marks)
Always draw neat pointer-update diagrams before writing C pseudocode for insertion or deletion in a doubly linked list.
                """.trimIndent(),
                createdAt = now - 2 * dayMs,
            ),
        )

        val mat2 = dao.insertMaterial(
            StudyMaterialEntity(
                title = "BCS302 Cache Mapping & Pipelining Handbook",
                description = "Concise PDF guide covering Direct, Associative, Set-Associative mapping and pipeline hazards.",
                materialType = "pdf",
                universityId = aktuId,
                courseId = btechId,
                branchId = cseId,
                academicYearId = year2Id,
                semesterId = sem3Id,
                subjectId = coaId,
                unitNumber = 2,
                examTypeCode = "EXTERNAL",
                subjectName = "Computer Organization & Architecture",
                subjectCode = "BCS302",
                semesterLabel = "Semester 3",
                yearLabel = "2nd Year",
                fileName = "BCS302_Memory_Pipelining.pdf",
                fileSizeLabel = "1.8 MB",
                downloadCount = 98,
                contentBody = """
CACHE MAPPING & INSTRUCTION PIPELINING (BCS302)

1. Cache Mapping Techniques
• Direct Mapping: Block j maps to line (j mod m). Fast lookup, higher conflict misses.
• Fully Associative: Any block can go in any line. Lowest miss rate, expensive parallel tag comparison.
• k-Way Set Associative: Compromise dividing cache into sets of k lines. Address split = [Tag | Set | Word].

2. Average Memory Access Time (AMAT)
AMAT = Hit Time + (Miss Rate × Miss Penalty)

3. Pipeline Hazards
• Structural Hazard: Hardware resource conflict (solved by duplicating resources).
• Data Hazard: RAW, WAR, WAW dependencies (solved via forwarding/bypassing or stalls).
• Control Hazard: Branch instructions (solved with branch prediction and delayed branching).
                """.trimIndent(),
                createdAt = now - 4 * dayMs,
            ),
        )

        dao.insertMaterial(
            StudyMaterialEntity(
                title = "DSTL Rapid Revision Formula Sheet",
                description = "One-shot exam recap covering posets, Hasse diagrams, truth tables, and Euler/Hamilton graphs.",
                materialType = "revision",
                universityId = aktuId,
                courseId = btechId,
                branchId = cseId,
                academicYearId = year2Id,
                semesterId = sem3Id,
                subjectId = dstlId,
                unitNumber = 1,
                examTypeCode = "EXTERNAL",
                subjectName = "Discrete Structures & Theory of Logic",
                subjectCode = "BCS303",
                semesterLabel = "Semester 3",
                yearLabel = "2nd Year",
                fileName = "DSTL_Revision_Sheet.pdf",
                fileSizeLabel = "950 KB",
                downloadCount = 215,
                contentBody = """
DSTL QUICK EXAM REVISION SHEET (BCS303)

• Equivalence Relation: Reflexive + Symmetric + Transitive.
• Partial Order Relation (Poset): Reflexive + Antisymmetric + Transitive.
• Lattice: A poset where every pair (a, b) has a unique LUB (join ∨) and GLB (meet ∧).
• Propositional Laws:
  - De Morgan: ¬(P ∧ Q) ≡ ¬P ∨ ¬Q
  - Contrapositive: (P → Q) ≡ (¬Q → ¬P)
• Graph Theory:
  - Handshaking Lemma: Σ deg(v) = 2|E|
  - Euler's Planar Formula: V - E + F = 2
  - Tree with n vertices always has (n - 1) edges.
                """.trimIndent(),
                createdAt = now - 1 * dayMs,
            ),
        )

        dao.insertMaterial(
            StudyMaterialEntity(
                title = "AKTU B.Tech CSE 2nd Year Official Syllabus (2025-26)",
                description = "Combined official curriculum covering Semester 3 & Semester 4 core subjects and lab practicals.",
                materialType = "syllabus",
                universityId = aktuId,
                courseId = btechId,
                branchId = cseId,
                academicYearId = year2Id,
                semesterId = sem3Id,
                subjectName = "All Core Subjects",
                subjectCode = "BTECH-CSE-Y2",
                semesterLabel = "Semester 3 & 4",
                yearLabel = "2nd Year",
                fileName = "AKTU_BTech_CSE_2ndYear_Syllabus.pdf",
                fileSizeLabel = "3.2 MB",
                downloadCount = 310,
                contentBody = """
AKTU B.TECH CSE — 2ND YEAR SYLLABUS (SEM 3 & SEM 4)

SEMESTER 3
• BCS301 — Data Structure (4 Credits)
• BCS302 — Computer Organization & Architecture (4 Credits)
• BCS303 — Discrete Structures & Theory of Logic (3 Credits)
• BAS301 — Technical Communication (3 Credits)
• BCS351 — Data Structure Lab (1 Credit)

SEMESTER 4
• BCS401 — Operating Systems (4 Credits)
• BCS402 — Theory of Automata & Formal Languages (4 Credits)
• BCS403 — Object Oriented Programming with Java (3 Credits)
• BAS401 — Mathematics IV (4 Credits)

Examination Scheme:
• PUT (Pre-University Test): Internal full-syllabus assessment
• External Semester Examination (AKTU): 70 Marks theory + 30 Marks internal (2-mark & 7-mark pattern)
                """.trimIndent(),
                createdAt = now - 6 * dayMs,
            ),
        )

        // Semester 4 material for cross-semester browsing
        dao.insertMaterial(
            StudyMaterialEntity(
                title = "OS Unit 1: Process Scheduling Algorithms",
                description = "FCFS, SJF, SRTF, Round Robin, and Priority scheduling with solved Gantt charts.",
                materialType = "unit_notes",
                universityId = aktuId,
                courseId = btechId,
                branchId = cseId,
                academicYearId = year2Id,
                semesterId = sem4Id,
                subjectId = osId,
                unitNumber = 1,
                examTypeCode = "EXTERNAL",
                subjectName = "Operating Systems",
                subjectCode = "BCS401",
                semesterLabel = "Semester 4",
                yearLabel = "2nd Year",
                fileName = "BCS401_Scheduling.pdf",
                fileSizeLabel = "1.6 MB",
                downloadCount = 67,
                contentBody = "OS Unit 1 covers Process Control Block (PCB), context switching, preemptive vs non-preemptive scheduling, and turnaround/waiting time formulas.",
                createdAt = now - 5 * dayMs,
            ),
        )

        // 9. Important Questions (Strictly 2 Marks & 7 Marks)
        val q1 = dao.insertQuestion(
            ImportantQuestionEntity(
                universityId = aktuId,
                courseId = btechId,
                branchId = cseId,
                semesterId = sem3Id,
                subjectId = dsId,
                subjectName = "Data Structure",
                subjectCode = "BCS301",
                unitNumber = 1,
                unitTitle = "Introduction & Linked Lists",
                questionText = "Define Time Complexity and Space Complexity with an example of Big-O notation.",
                marks = 2,
                difficulty = "easy",
                askedInYears = "2022, 2024",
                answerText = "Time complexity measures how an algorithm's execution time grows with input size n; space complexity measures auxiliary memory required. For example, Binary Search runs in O(log n) time and O(1) iterative space.",
                explanation = "Keep 2-mark answers crisp (3–4 lines) with one concrete complexity example.",
            ),
        )
        dao.insertQuestion(
            ImportantQuestionEntity(
                universityId = aktuId,
                courseId = btechId,
                branchId = cseId,
                semesterId = sem3Id,
                subjectId = coaId,
                subjectName = "Computer Organization & Architecture",
                subjectCode = "BCS302",
                unitNumber = 2,
                unitTitle = "Memory Hierarchy & Pipelining",
                questionText = "Differentiate between Spatial Locality and Temporal Locality of reference.",
                marks = 2,
                difficulty = "easy",
                askedInYears = "2023, 2025",
                answerText = "Temporal locality means recently accessed data is likely to be accessed again soon (e.g., loop counters). Spatial locality means data stored near a recently accessed address is likely to be accessed next (e.g., array elements).",
                explanation = "Mention cache line prefetching as a bonus point.",
            ),
        )
        dao.insertQuestion(
            ImportantQuestionEntity(
                universityId = aktuId,
                courseId = btechId,
                branchId = cseId,
                semesterId = sem3Id,
                subjectId = dsId,
                subjectName = "Data Structure",
                subjectCode = "BCS301",
                unitNumber = 4,
                unitTitle = "Trees & Graphs",
                questionText = "Explain AVL Tree rotations (LL, RR, LR, RL) and construct an AVL tree by inserting: 30, 20, 40, 10, 25, 35, 50, 5.",
                marks = 7,
                difficulty = "hard",
                askedInYears = "2021, 2023, 2024",
                answerText = "An AVL tree maintains balance factor BF = height(left) - height(right) in {-1, 0, +1} at every node.\n• LL Rotation: Single right rotation.\n• RR Rotation: Single left rotation.\n• LR Rotation: Left rotation on left child, then right rotation on node.\n• RL Rotation: Right rotation on right child, then left rotation on node.\nShow each insertion step and recompute balance factors after every insert.",
                explanation = "Draw balanced subtrees clearly at every rotation step to earn full 7/7 marks.",
            ),
        )
        dao.insertQuestion(
            ImportantQuestionEntity(
                universityId = aktuId,
                courseId = btechId,
                branchId = cseId,
                semesterId = sem3Id,
                subjectId = coaId,
                subjectName = "Computer Organization & Architecture",
                subjectCode = "BCS302",
                unitNumber = 1,
                unitTitle = "Bus Architecture & Data Representation",
                questionText = "Explain Booth's multiplication algorithm with a flowchart and multiply (-7) × (+3) using 5-bit signed representation.",
                marks = 7,
                difficulty = "medium",
                askedInYears = "2022, 2024, 2025",
                answerText = "Booth's algorithm multiplies signed 2's complement numbers by inspecting bit pair (Q0, Q-1):\n• 00 or 11: Arithmetic Shift Right (ASR) only.\n• 10: A = A - M, then ASR.\n• 01: A = A + M, then ASR.\nFor M = -7 (11001) and Q = +3 (00011), after 5 cycles the product register AQ equals -21 (1111101011).",
                explanation = "Always tabulate AC, Q, Q-1, and Count for all n cycles.",
            ),
        )
        dao.insertQuestion(
            ImportantQuestionEntity(
                universityId = aktuId,
                courseId = btechId,
                branchId = cseId,
                semesterId = sem3Id,
                subjectId = dstlId,
                subjectName = "Discrete Structures & Theory of Logic",
                subjectCode = "BCS303",
                unitNumber = 1,
                unitTitle = "Sets, Relations & Posets",
                questionText = "Draw the Hasse diagram of (D24, |) and determine whether it forms a complemented lattice.",
                marks = 7,
                difficulty = "medium",
                askedInYears = "2023",
                answerText = "Divisors of 24 are {1, 2, 3, 4, 6, 8, 12, 24}. Every pair has unique GCD (GLB) and LCM (LUB), so it is a lattice with bounds 1 and 24. Checking complements: element 2 has no x such that gcd(2, x)=1 and lcm(2, x)=24, so (D24, |) is NOT complemented.",
                explanation = "State the exact missing complement pair clearly in the conclusion.",
            ),
        )

        // 10. PYQs (PUT & External)
        val pyq1 = dao.insertPyq(
            PyqEntity(
                title = "Data Structure (BCS301) — AKTU External Paper",
                universityId = aktuId,
                courseId = btechId,
                branchId = cseId,
                semesterId = sem3Id,
                subjectId = dsId,
                subjectName = "Data Structure",
                subjectCode = "BCS301",
                semesterLabel = "Semester 3",
                examTypeCode = "EXTERNAL",
                examTypeName = "External Semester Examination (AKTU)",
                examYear = 2024,
                academicSession = "2024-25",
                fileName = "BCS301_External_2024.pdf",
                fileSizeLabel = "2.2 MB",
                downloadCount = 188,
                contentBody = """
DR. A.P.J. ABDUL KALAM TECHNICAL UNIVERSITY
B.TECH (SEM III) THEORY EXAMINATION 2024-25
DATA STRUCTURE (BCS301) · Max Marks: 70 · Time: 3 Hours

SECTION A (Attempt all — 2 Marks each)
1. Differentiate between linear and non-linear data structures.
2. What is tail recursion? Give a short example.
3. Define complete binary tree vs full binary tree.
4. Explain collision in hashing.

SECTION B & C (7 Marks each)
5. Write an algorithm to convert an infix expression to postfix using a stack. Trace on A+(B*C-(D/E^F)*G)*H.
6. Construct an AVL tree from keys: 21, 26, 30, 9, 4, 14, 28, 18, 15, 10.
7. Apply Dijkstra's algorithm to find shortest paths from source vertex A.
                """.trimIndent(),
            ),
        )
        dao.insertPyq(
            PyqEntity(
                title = "Computer Organization (BCS302) — PUT Paper",
                universityId = aktuId,
                courseId = btechId,
                branchId = cseId,
                semesterId = sem3Id,
                subjectId = coaId,
                subjectName = "Computer Organization & Architecture",
                subjectCode = "BCS302",
                semesterLabel = "Semester 3",
                examTypeCode = "PUT",
                examTypeName = "PUT (Pre-University Test)",
                examYear = 2025,
                academicSession = "2025-26",
                fileName = "BCS302_PUT_2025.pdf",
                fileSizeLabel = "1.7 MB",
                downloadCount = 91,
                contentBody = """
PRE-UNIVERSITY TEST (PUT) 2025-26
COMPUTER ORGANIZATION & ARCHITECTURE (BCS302)

SECTION A (2 Marks)
1. Define bus arbitration.
2. What is locality of reference?
3. Distinguish between RISC and CISC processors.

SECTION B (7 Marks)
4. Explain Booth's algorithm with a solved example for (-5) × (-4).
5. Derive the formula for 4-way set-associative cache address mapping and calculate tag bits for a 64 KB cache with 16-byte blocks.
                """.trimIndent(),
            ),
        )
        dao.insertPyq(
            PyqEntity(
                title = "DSTL (BCS303) — AKTU External Paper",
                universityId = aktuId,
                courseId = btechId,
                branchId = cseId,
                semesterId = sem3Id,
                subjectId = dstlId,
                subjectName = "Discrete Structures & Theory of Logic",
                subjectCode = "BCS303",
                semesterLabel = "Semester 3",
                examTypeCode = "EXTERNAL",
                examTypeName = "External Semester Examination (AKTU)",
                examYear = 2024,
                academicSession = "2024-25",
                fileName = "BCS303_External_2024.pdf",
                fileSizeLabel = "1.9 MB",
                downloadCount = 132,
                contentBody = "AKTU BCS303 2024-25 paper covering equivalence relations, modular lattices, propositional tautologies, and graph isomorphism.",
            ),
        )

        // 11. Upcoming Exam Schedule (future dates relative to today so countdown works!)
        val fmt = DateTimeFormatter.ISO_LOCAL_DATE
        val today = LocalDate.now()
        dao.insertExamCoverage(
            ExamCoverageEntity(
                examinationTypeId = putId,
                subjectId = dsId,
                subjectName = "Data Structure",
                subjectCode = "BCS301",
                examDate = today.plusDays(9).format(fmt),
                examTime = "10:00 AM",
                durationMinutes = 180,
                notes = "Units 1 to 4 · Academic Block A",
            ),
        )
        dao.insertExamCoverage(
            ExamCoverageEntity(
                examinationTypeId = putId,
                subjectId = coaId,
                subjectName = "Computer Organization & Architecture",
                subjectCode = "BCS302",
                examDate = today.plusDays(12).format(fmt),
                examTime = "10:00 AM",
                durationMinutes = 180,
                notes = "Full syllabus including Booth's & Cache mapping",
            ),
        )
        dao.insertExamCoverage(
            ExamCoverageEntity(
                examinationTypeId = externalId,
                subjectId = dstlId,
                subjectName = "Discrete Structures & Theory of Logic",
                subjectCode = "BCS303",
                examDate = today.plusDays(26).format(fmt),
                examTime = "09:30 AM",
                durationMinutes = 180,
                notes = "Official AKTU Semester Theory Centre",
            ),
        )

        // 12. Announcements & Notifications
        val ann1 = dao.insertAnnouncement(
            AnnouncementEntity(
                title = "PUT Schedule Released for Semester 3",
                body = "The Pre-University Test (PUT) timetable for B.Tech 2nd Year CSE (BCS301, BCS302, BCS303, BAS301) is now live inside the Exam Hub. Report to your exam hall 20 minutes prior to commencement with your college ID card.",
                category = "exam_schedule",
                priority = "important",
                isPinned = true,
                senderRole = "super_admin",
                createdAt = now - 3 * 3_600_000L,
            ),
        )
        val ann2 = dao.insertAnnouncement(
            AnnouncementEntity(
                title = "New BCS301 & BCS302 Revision Notes Published",
                body = "Freshly reviewed unit-wise notes and the DSTL Rapid Revision Formula Sheet are now available under Notes & Study Materials. Bookmark your key files for offline exam prep.",
                category = "new_material",
                priority = "normal",
                senderRole = "vice_admin",
                createdAt = now - 1 * dayMs,
            ),
        )
        val ann3 = dao.insertAnnouncement(
            AnnouncementEntity(
                title = "Campus TechFest 2026 Hackathon Registrations Open",
                body = "Form teams of 2–4 students to participate in the 24-hour Campus Life Hackathon. Tracks include EdTech, Sustainability, and Open Innovation. Registration closes this Friday.",
                category = "event_activity",
                priority = "normal",
                senderRole = "assistant_admin",
                createdAt = now - 2 * dayMs,
            ),
        )

        dao.insertNotification(
            NotificationEntity(
                userId = studentId,
                announcementId = ann1,
                title = "PUT Schedule Released for Semester 3",
                message = "Data Structure (BCS301) starts in 9 days. Tap to view full schedule.",
                category = "exam_schedule",
                priority = "important",
                senderRole = "super_admin",
                isRead = false,
                createdAt = now - 3 * 3_600_000L,
            ),
        )
        dao.insertNotification(
            NotificationEntity(
                userId = studentId,
                announcementId = ann2,
                title = "New BCS301 Notes Uploaded",
                message = "Unit 1 Asymptotic Notations & Linked Lists notes are ready to read.",
                category = "new_material",
                priority = "normal",
                senderRole = "vice_admin",
                isRead = false,
                createdAt = now - 1 * dayMs,
            ),
        )
        dao.insertNotification(
            NotificationEntity(
                userId = studentId,
                announcementId = ann3,
                title = "TechFest 2026 Hackathon Open",
                message = "Registrations close Friday. Build your team early!",
                category = "event_activity",
                priority = "normal",
                senderRole = "assistant_admin",
                isRead = true,
                createdAt = now - 2 * dayMs,
            ),
        )

        // Seed 1 saved material, 1 bookmarked question, and 2 recently viewed items
        dao.saveMaterial(SavedMaterialEntity(userId = studentId, materialId = mat1))
        dao.bookmarkQuestion(BookmarkedQuestionEntity(userId = studentId, questionId = q1))
        dao.insertRecentlyViewed(
            RecentlyViewedEntity(
                userId = studentId,
                itemType = "material",
                itemId = mat2,
                title = "BCS302 Cache Mapping & Pipelining Handbook",
                subjectCode = "BCS302",
                viewedAt = now - 6 * 3_600_000L,
            ),
        )
        dao.insertRecentlyViewed(
            RecentlyViewedEntity(
                userId = studentId,
                itemType = "pyq",
                itemId = pyq1,
                title = "Data Structure (BCS301) — AKTU External Paper",
                subjectCode = "BCS301",
                viewedAt = now - 18 * 3_600_000L,
            ),
        )

        // Silence unused warning
        @Suppress("UNUSED_EXPRESSION")
        tcId
    }
}
