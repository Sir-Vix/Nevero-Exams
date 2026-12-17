
import "../styles/CreateQuestionPage.css";
import { useState } from "react";

function CreateQuestionPage() {
    const [questionType, setQuestionType] = useState("multiple-choice");
    const [questionText, setQuestionText] = useState("");
    const [marks, setMarks] = useState("");
    const [gradingMethod, setGradingMethod] = useState("self");
    const [allowPartialCredit, setAllowPartialCredit] = useState(false);

    const [options, setOptions] = useState([
        { id: 1, text: "", correct: false },
        { id: 2, text: "", correct: false },
        { id: 3, text: "", correct: false },
        { id: 4, text: "", correct: false }
    ]);

    const [trueFalseAnswer, setTrueFalseAnswer] = useState("true");
    const [shortAnswer, setShortAnswer] = useState("");
    const [numericAnswer, setNumericAnswer] = useState("");
    const [tolerance, setTolerance] = useState("0");
    const [modelAnswer, setModelAnswer] = useState("");

    const [pairs, setPairs] = useState([
        { id: 1, left: "", right: "" },
        { id: 2, left: "", right: "" }
    ]);

    const [orderingItems, setOrderingItems] = useState([
        { id: 1, text: "" },
        { id: 2, text: "" },
        { id: 3, text: "" }
    ]);

    const questionTypes = [
        { value: "multiple-choice", label: "اختيار من متعدد" },
        { value: "multiple-select", label: "اختيار متعدد" },
        { value: "true-false", label: "صح أو خطأ" },
        { value: "short-answer", label: "إجابة قصيرة" },
        { value: "essay", label: "مقالي" },
        { value: "numeric", label: "إجابة رقمية" },
        { value: "matching", label: "توصيل" },
        { value: "ordering", label: "ترتيب" },
        { value: "drawing", label: "حل بالرسم" }
    ];

    function getNewId(items) {
        return Math.max(0, ...items.map(item => item.id)) + 1;
    }

    function updateOption(id, value) {
        setOptions(options.map(option =>
            option.id === id
                ? { ...option, text: value }
                : option
        ));
    }

    function toggleCorrectOption(id) {
        setOptions(options.map(option => ({
            ...option,
            correct: questionType === "multiple-choice"
                ? option.id === id
                : option.id === id ? !option.correct : option.correct
        })));
    }

    function addOption() {
        setOptions([
            ...options,
            { id: getNewId(options), text: "", correct: false }
        ]);
    }

    function removeOption(id) {
        setOptions(options.filter(option => option.id !== id));
    }

    function addPair() {
        setPairs([
            ...pairs,
            { id: getNewId(pairs), left: "", right: "" }
        ]);
    }

    function updatePair(id, field, value) {
        setPairs(pairs.map(pair =>
            pair.id === id ? { ...pair, [field]: value } : pair
        ));
    }

    function removePair(id) {
        setPairs(pairs.filter(pair => pair.id !== id));
    }

    function addOrderingItem() {
        setOrderingItems([
            ...orderingItems,
            { id: getNewId(orderingItems), text: "" }
        ]);
    }

    function updateOrderingItem(id, value) {
        setOrderingItems(orderingItems.map(item =>
            item.id === id ? { ...item, text: value } : item
        ));
    }

    function removeOrderingItem(id) {
        setOrderingItems(orderingItems.filter(item => item.id !== id));
    }

    function handleSubmit(event) {
        event.preventDefault();

        if (
            (questionType === "multiple-choice" ||
                questionType === "multiple-select") &&
            (!options.some(option => option.correct) ||
                options.some(option => !option.text.trim()))
        ) {
            alert("اكتب كل الاختيارات وحدد الإجابة الصحيحة.");
            return;
        }

        if (questionType === "multiple-choice" &&
            options.filter(option => option.correct).length !== 1) {
            alert("حدد إجابة صحيحة واحدة فقط.");
            return;
        }

        if (questionType === "matching" &&
            pairs.some(pair => !pair.left.trim() || !pair.right.trim())) {
            alert("أكمل كل عناصر التوصيل.");
            return;
        }

        if (questionType === "ordering" &&
            orderingItems.some(item => !item.text.trim())) {
            alert("أكمل كل عناصر الترتيب.");
            return;
        }

        alert("بيانات السؤال مكتملة مبدئيًا. حفظ السؤال في البنك هننفذه في مرحلة الربط والتخزين.");
    }

    return (
        <div className="create-question-page">

            <div className="create-question-header">
                <h1>إنشاء سؤال جديد</h1>
                <p>حدد نوع السؤال وأدخل بياناته والإجابة الصحيحة.</p>
            </div>

            <form className="create-question-form" onSubmit={handleSubmit}>

                <div className="form-group">
                    <label>نوع السؤال</label>
                    <select
                        value={questionType}
                        onChange={event => setQuestionType(event.target.value)}
                    >
                        {questionTypes.map(type => (
                            <option key={type.value} value={type.value}>
                                {type.label}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="form-group">
                    <label>نص السؤال</label>
                    <textarea
                        value={questionText}
                        onChange={event => setQuestionText(event.target.value)}
                        placeholder="اكتب السؤال هنا..."
                        required
                    />
                </div>

                {/* اختيار من متعدد واختيار متعدد */}

                {(questionType === "multiple-choice" ||
                    questionType === "multiple-select") && (
                    <div className="form-group">
                        <label>الاختيارات والإجابات الصحيحة</label>

                        {options.map((option, index) => (
                            <div className="question-option" key={option.id}>
                                <input
                                    type={questionType === "multiple-choice" ? "radio" : "checkbox"}
                                    name="correct-option"
                                    checked={option.correct}
                                    onChange={() => toggleCorrectOption(option.id)}
                                />

                                <input
                                    type="text"
                                    value={option.text}
                                    onChange={event =>
                                        updateOption(option.id, event.target.value)
                                    }
                                    placeholder={`الاختيار ${index + 1}`}
                                    required
                                />

                                {options.length > 2 && (
                                    <button
                                        type="button"
                                        onClick={() => removeOption(option.id)}
                                    >
                                        حذف
                                    </button>
                                )}
                            </div>
                        ))}

                        <button type="button" onClick={addOption}>
                            + إضافة اختيار
                        </button>

                        <p>
                            {questionType === "multiple-choice"
                                ? "حدد إجابة صحيحة واحدة."
                                : "حدد جميع الإجابات الصحيحة."}
                        </p>
                    </div>
                )}

                {/* صح أو خطأ */}

                {questionType === "true-false" && (
                    <div className="form-group">
                        <label>الإجابة الصحيحة</label>

                        <select
                            value={trueFalseAnswer}
                            onChange={event => setTrueFalseAnswer(event.target.value)}
                        >
                            <option value="true">صح</option>
                            <option value="false">خطأ</option>
                        </select>
                    </div>
                )}

                {/* إجابة قصيرة */}

                {questionType === "short-answer" && (
                    <div className="form-group">
                        <label>الإجابة النموذجية</label>

                        <textarea
                            value={shortAnswer}
                            onChange={event => setShortAnswer(event.target.value)}
                            placeholder="اكتب الإجابة المقبولة..."
                            required
                        />
                    </div>
                )}

                {/* إجابة رقمية */}

                {questionType === "numeric" && (
                    <>
                        <div className="form-group">
                            <label>الإجابة الرقمية الصحيحة</label>

                            <input
                                type="number"
                                step="any"
                                value={numericAnswer}
                                onChange={event => setNumericAnswer(event.target.value)}
                                required
                            />
                        </div>

                        <div className="form-group">
                            <label>هامش السماح في الإجابة</label>

                            <input
                                type="number"
                                min="0"
                                step="any"
                                value={tolerance}
                                onChange={event => setTolerance(event.target.value)}
                            />
                        </div>
                    </>
                )}

                {/* مقالي */}

                {questionType === "essay" && (
                    <>
                        <div className="form-group">
                            <label>الإجابة النموذجية أو معايير التصحيح</label>

                            <textarea
                                value={modelAnswer}
                                onChange={event => setModelAnswer(event.target.value)}
                                placeholder="اكتب الإجابة النموذجية أو معايير التقييم..."
                            />
                        </div>

                        <div className="form-group">
                            <label>طريقة التصحيح</label>

                            <select
                                value={gradingMethod}
                                onChange={event => setGradingMethod(event.target.value)}
                            >
                                <option value="self">تصحيح ذاتي</option>
                                <option value="owner">تصحيح صاحب السؤال</option>
                            </select>
                        </div>
                    </>
                )}

                {/* توصيل */}

                {questionType === "matching" && (
                    <div className="form-group">
                        <label>عناصر التوصيل</label>

                        {pairs.map((pair, index) => (
                            <div className="matching-pair" key={pair.id}>
                                <input
                                    value={pair.left}
                                    onChange={event =>
                                        updatePair(pair.id, "left", event.target.value)
                                    }
                                    placeholder={`العنصر الأول ${index + 1}`}
                                    required
                                />

                                <input
                                    value={pair.right}
                                    onChange={event =>
                                        updatePair(pair.id, "right", event.target.value)
                                    }
                                    placeholder={`العنصر المقابل ${index + 1}`}
                                    required
                                />

                                {pairs.length > 2 && (
                                    <button
                                        type="button"
                                        onClick={() => removePair(pair.id)}
                                    >
                                        حذف
                                    </button>
                                )}
                            </div>
                        ))}

                        <button type="button" onClick={addPair}>
                            + إضافة زوج
                        </button>
                    </div>
                )}

                {/* ترتيب */}

                {questionType === "ordering" && (
                    <div className="form-group">
                        <label>العناصر بالترتيب الصحيح</label>

                        {orderingItems.map((item, index) => (
                            <div className="ordering-item" key={item.id}>
                                <span>{index + 1}</span>

                                <input
                                    value={item.text}
                                    onChange={event =>
                                        updateOrderingItem(item.id, event.target.value)
                                    }
                                    placeholder={`العنصر ${index + 1}`}
                                    required
                                />

                                {orderingItems.length > 2 && (
                                    <button
                                        type="button"
                                        onClick={() => removeOrderingItem(item.id)}
                                    >
                                        حذف
                                    </button>
                                )}
                            </div>
                        ))}

                        <button type="button" onClick={addOrderingItem}>
                            + إضافة عنصر
                        </button>
                    </div>
                )}

                {/* حل بالرسم */}

                {questionType === "drawing" && (
                    <>
                        <div className="form-group">
                            <label>تعليمات الحل أو معايير الرسم</label>

                            <textarea
                                value={modelAnswer}
                                onChange={event => setModelAnswer(event.target.value)}
                                placeholder="اكتب المطلوب في الرسم أو معايير تقييمه..."
                            />
                        </div>

                        <div className="form-group">
                            <label>طريقة التصحيح</label>

                            <select
                                value={gradingMethod}
                                onChange={event => setGradingMethod(event.target.value)}
                            >
                                <option value="self">تصحيح ذاتي</option>
                                <option value="owner">تصحيح صاحب السؤال</option>
                            </select>
                        </div>
                    </>
                )}

                {/* الدرجة والتصحيح */}

                <div className="form-group">
                    <label>درجة السؤال</label>

                    <input
                        type="number"
                        min="1"
                        value={marks}
                        onChange={event => setMarks(event.target.value)}
                        placeholder="اكتب الدرجة"
                        required
                    />
                </div>

                <div className="form-group partial-credit-group">
                    <label>
                        <input
                            type="checkbox"
                            checked={allowPartialCredit}
                            onChange={event =>
                                setAllowPartialCredit(event.target.checked)
                            }
                        />
                        السماح بالدرجات الجزئية
                    </label>
                </div>

                <button type="submit">
                    متابعة
                </button>

            </form>
        </div>
    );
}

export default CreateQuestionPage;
