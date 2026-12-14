
import "../styles/CreateExamPage.css";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

function CreateExamPage() {
    const navigate = useNavigate();
    const { subjectName, chapterId, lessonId } = useParams();

    const [examTitle, setExamTitle] = useState("");
    const [questionsCount, setQuestionsCount] = useState("");
    const [totalMarks, setTotalMarks] = useState("");
    const [duration, setDuration] = useState("");

    function handleSubmit(event) {
        event.preventDefault();

        alert("تم إدخال بيانات الامتحان مؤقتًا. هنكمل اختيار الأسئلة في الخطوة الجاية.");
    }

    return (
        <div className="create-exam-page">

            <button
                type="button"
                onClick={() =>
                    navigate(`/subject/${subjectName}/chapter/${chapterId}/lesson/${lessonId}/exams`)
                }
            >
                الرجوع للامتحانات
            </button>

            <div className="create-exam-header">
                <h1>إنشاء امتحان جديد</h1>
                <p>أدخل البيانات الأساسية للامتحان.</p>
            </div>

            <form className="create-exam-form" onSubmit={handleSubmit}>

                <div className="form-group">
                    <label>اسم الامتحان</label>
                    <input
                        type="text"
                        value={examTitle}
                        onChange={(event) => setExamTitle(event.target.value)}
                        placeholder="اكتب اسم الامتحان"
                        required
                    />
                </div>

                <div className="form-group">
                    <label>عدد الأسئلة</label>
                    <input
                        type="number"
                        min="1"
                        value={questionsCount}
                        onChange={(event) => setQuestionsCount(event.target.value)}
                        placeholder="عدد الأسئلة"
                        required
                    />
                </div>

                <div className="form-group">
                    <label>الدرجة الكلية</label>
                    <input
                        type="number"
                        min="1"
                        value={totalMarks}
                        onChange={(event) => setTotalMarks(event.target.value)}
                        placeholder="الدرجة الكلية"
                        required
                    />
                </div>

                <div className="form-group">
                    <label>مدة الامتحان بالدقائق</label>
                    <input
                        type="number"
                        min="1"
                        value={duration}
                        onChange={(event) => setDuration(event.target.value)}
                        placeholder="مدة الامتحان"
                        required
                    />
                </div>

                <button type="submit">
                    متابعة
                </button>

            </form>

        </div>
    );
}

export default CreateExamPage;
