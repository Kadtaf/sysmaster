/**
 * Question (alias x) d'un pack d'exercices vendu ou proposé à la vente : hors des banques d'examen et du
 * test de positionnement. Elle appartient à son auteur, et un acheteur qui en connaît la correction ne
 * doit pas la retrouver à l'examen. Une mise en vente refusée rend ses questions à la banque.
 */
export const NOT_SOLD = `NOT EXISTS (SELECT 1 FROM assessment.quiz_questions sq
                                     JOIN billing.marketplace_products sp ON sp.quiz_id = sq.quiz_id AND sp.status <> 'rejected'
                                    WHERE sq.question_id = x.id)`;
