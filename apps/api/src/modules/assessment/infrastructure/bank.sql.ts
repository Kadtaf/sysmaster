/**
 * Question (alias x) d'un quiz réservé à l'entraînement (quiz d'un cours) : l'apprenant en a vu la
 * correction, elle ne sert donc ni aux examens ni au test de positionnement.
 */
export const NOT_PRACTICE_ONLY = `NOT EXISTS (SELECT 1 FROM assessment.quiz_questions eq
                                     JOIN assessment.quizzes ez ON ez.id = eq.quiz_id AND ez.practice_only
                                    WHERE eq.question_id = x.id)`;

/**
 * Question (alias x) d'un pack d'exercices vendu ou proposé à la vente : hors des banques d'examen et du
 * test de positionnement. Elle appartient à son auteur, et un acheteur qui en connaît la correction ne
 * doit pas la retrouver à l'examen. Une mise en vente refusée rend ses questions à la banque.
 */
export const NOT_SOLD = `NOT EXISTS (SELECT 1 FROM assessment.quiz_questions sq
                                     JOIN billing.marketplace_products sp ON sp.quiz_id = sq.quiz_id AND sp.status <> 'rejected'
                                    WHERE sq.question_id = x.id)`;
