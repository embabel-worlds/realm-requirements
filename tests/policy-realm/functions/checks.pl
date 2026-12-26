too_large(P) :- paid_from(P, A), amount(P, X), balance(A, B), X > 0.2 * B.
paid_from(P, A) :- cypher("MATCH (p:Payment)-[:FROM]->(a:Account) RETURN p.id, a.id", [P, A]).
amount(P, X) :- cypher("MATCH (p:Payment) RETURN p.id, p.amount", [P, X]).
balance(A, B) :- cypher("MATCH (a:Account) RETURN a.id, a.balance", [A, B]).
