
import "../styles/SubjectPage.css";
import { useParams, useNavigate } from "react-router-dom";

function SubjectPage() {
    const { subjectName } = useParams();
    const navigate = useNavigate();

    const subjects = {
        arabic: "اللغة العربية",
        english: "اللغة الانجليزية",
        history: "التاريخ الوطني",
        programming: "البرمجة",
        psychology: "علم النفس"
    };

    const sections = [
        {
            id: "chapters",
            title: "الفصول والدروس",
            description: "تصفح فصول ودروس المادة",
            icon: "📚"
        },
        {
            id: "exams",
            title: "الامتحانات",
            description: "حل الامتحانات ومتابعة نتائجك",
            icon: "📝"
        },
        {
            id: "questions",
            title: "بنك الأسئلة",
            description: "استعرض الأسئلة وتدرب عليها",
            icon: "❓"
        },
        {
            id: "mistakes",
            title: "الأخطاء والمراجعة",
            description: "راجع أخطاءك والأسئلة الصعبة",
            icon: "🔄"
        },
        {
            id: "statistics",
            title: "الأداء والإحصائيات",
            description: "تابع مستواك وتطورك في المادة",
            icon: "📊"
        }
    ];

    function openSection(sectionId) {
        if (sectionId === "chapters") {
            navigate(`/subject/${subjectName}/chapter/1`);
        } else {
            navigate(`/subject/${subjectName}/${sectionId}`);
        }
    }

    return (
        <div className="subject-page">
            <button onClick={() => navigate("/")}>
                الرجوع للرئيسية
            </button>

            <h1>{subjects[subjectName]}</h1>
            <p>أهلا بيك في صفحة المادة</p>

            <h2>أقسام المادة</h2>

            <div className="subject-sections">
                {sections.map((section) => (
                    <div
                        className="section-card"
                        key={section.id}
                        onClick={() => openSection(section.id)}
                    >
                        <span className="section-icon">
                            {section.icon}
                        </span>

                        <h3>{section.title}</h3>
                        <p>{section.description}</p>
                    </div>
                ))}
            </div>
        </div>
    );
}

export default SubjectPage;
