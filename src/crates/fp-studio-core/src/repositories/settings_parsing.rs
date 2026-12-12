//! settings テーブルの生の値から `StudioSettings` を組み立てる純粋ロジック。

use std::collections::HashMap;

use serde_json::Value;

use crate::domain::fp::{
    DEFAULT_PRODUCTIVITY, StudioSettings, parse_number, resolve_difficulty_rules,
    resolve_weight_table,
};

/// `rows` は (key, value)。読めない値は例外にせず既定値で補う。
pub fn build_studio_settings(rows: &[(String, String)]) -> StudioSettings {
    let map: HashMap<&str, &str> = rows
        .iter()
        .map(|(key, value)| (key.as_str(), value.as_str()))
        .collect();
    let json = |key: &str| -> Option<Value> {
        map.get(key)
            .and_then(|value| serde_json::from_str(value).ok())
    };

    StudioSettings {
        default_productivity: map
            .get("defaultProductivity")
            .map(|value| parse_number(value))
            .filter(|number| number.is_finite())
            .unwrap_or(DEFAULT_PRODUCTIVITY),
        // JSON として読めても型が違うことがある。形の検証と標準値での補完は domain に任せる。
        difficulty_rules: resolve_difficulty_rules(json("difficultyRules").as_ref()),
        weight_table: resolve_weight_table(json("weightTable").as_ref()),
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::domain::fp::{
        DEFAULT_DIFFICULTY_RULES, DEFAULT_WEIGHT_TABLE, DifficultyRule, FunctionType, WeightRow,
        WeightTable,
    };

    fn build(rows: &[(&str, &str)]) -> StudioSettings {
        let rows: Vec<_> = rows
            .iter()
            .map(|(k, v)| (k.to_string(), v.to_string()))
            .collect();
        build_studio_settings(&rows)
    }

    mod 正常な設定の解釈 {
        use super::*;

        #[test]
        fn 行が空のときは既定設定を返す() {
            assert_eq!(build(&[]), StudioSettings::default());
        }

        #[test]
        fn 保存済みのデフォルト生産性を使う() {
            for (text, value) in [("1", 1.0), ("2.5", 2.5)] {
                assert_eq!(
                    build(&[("defaultProductivity", text)]).default_productivity,
                    value
                );
            }
        }

        #[test]
        fn 難易度ルールと重み表の_json_を解釈する() {
            let weights = WeightTable {
                ei: WeightRow {
                    low: 30.0,
                    average: 40.0,
                    high: 60.0,
                },
                ..DEFAULT_WEIGHT_TABLE
            };
            let settings = build(&[
                (
                    "difficultyRules",
                    &serde_json::to_string(&DEFAULT_DIFFICULTY_RULES).unwrap(),
                ),
                ("weightTable", &serde_json::to_string(&weights).unwrap()),
            ]);

            assert_eq!(settings.difficulty_rules, DEFAULT_DIFFICULTY_RULES);
            assert_eq!(settings.weight_table, weights);
        }

        #[test]
        fn 複数の設定キーをまとめて解釈する() {
            let settings = build(&[
                ("defaultProductivity", "1.75"),
                (
                    "weightTable",
                    &serde_json::to_string(&DEFAULT_WEIGHT_TABLE).unwrap(),
                ),
            ]);

            assert_eq!(settings.default_productivity, 1.75);
            assert_eq!(settings.weight_table, DEFAULT_WEIGHT_TABLE);
            assert_eq!(settings.difficulty_rules, DEFAULT_DIFFICULTY_RULES);
        }
    }

    mod 欠損や壊れた設定の既定値フォールバック {
        use super::*;

        #[test]
        fn 数値に変換できないデフォルト生産性は既定値にする() {
            assert_eq!(
                build(&[("defaultProductivity", "abc")]).default_productivity,
                1.25
            );
        }

        #[test]
        fn 壊れた_json_の難易度ルールは既定値にする() {
            assert_eq!(
                build(&[("difficultyRules", "{壊れた")]).difficulty_rules,
                DEFAULT_DIFFICULTY_RULES
            );
        }

        #[test]
        fn 壊れた_json_の重み表は既定値にする() {
            assert_eq!(
                build(&[("weightTable", "not-json")]).weight_table,
                DEFAULT_WEIGHT_TABLE
            );
        }
    }

    mod json_としては正しいが型が違う設定 {
        use super::*;

        #[test]
        fn 難易度ルールが配列でないときは標準値を使う() {
            for value in [r#"{"functionType":"EI"}"#, r#""text""#, "42", "null"] {
                assert_eq!(
                    build(&[("difficultyRules", value)]).difficulty_rules,
                    DEFAULT_DIFFICULTY_RULES
                );
            }
        }

        #[test]
        fn 重みがオブジェクトでないときは標準値を使う() {
            for value in ["[1,2,3]", r#""text""#, "42", "null"] {
                assert_eq!(
                    build(&[("weightTable", value)]).weight_table,
                    DEFAULT_WEIGHT_TABLE
                );
            }
        }

        #[test]
        fn 形の正しくない機能種別だけ標準値を使う() {
            let broken_rules = [
                json!({ "functionType": "EI", "det": ["a", 16], "reference": [1, 2] }),
                json!({ "functionType": "EI", "det": [5], "reference": [1, 2] }),
                json!({ "functionType": "EI", "det": 5, "reference": [1, 2] }),
                json!({ "functionType": "EI", "det": [5, 16], "reference": [1, null] }),
                json!({ "functionType": "EI", "det": [5, 16] }),
            ];
            let custom_eo = json!({ "functionType": "EO", "det": [7, 21], "reference": [2, 4] });
            let mut want = DEFAULT_DIFFICULTY_RULES;
            want[1] = DifficultyRule {
                function_type: FunctionType::EO,
                det: [7.0, 21.0],
                reference: [2.0, 4.0],
            };

            for broken in broken_rules {
                let value = json!([broken, custom_eo]).to_string();
                assert_eq!(
                    build(&[("difficultyRules", &value)]).difficulty_rules,
                    want,
                    "{value}"
                );
            }
        }

        #[test]
        fn 難易度ルールの要素がオブジェクトでないときは無視する() {
            assert_eq!(
                build(&[("difficultyRules", r#"[null,"EI",3]"#)]).difficulty_rules,
                DEFAULT_DIFFICULTY_RULES
            );
        }
    }
}
