(defn positive "A payment is more than nothing" [p] (> (get-or (:amount p) 0) 0))
